// Compute descriptive observations only. Inputs must cover the same two windows.
const finite = Number.isFinite;
function summarize(rows) {
  if (!rows.length || rows.some(row => !row)) return null;
  const sumMetric = key => rows.every(row => finite(row[key])) ? rows.reduce((sum, row) => sum + row[key], 0) : null;
  const clicks = sumMetric("clicks"), impressions = sumMetric("impressions");
  const ranked = rows.filter(row => row.impressions > 0 && finite(row.position));
  const weight = ranked.reduce((sum, row) => sum + row.impressions, 0);
  return { clicks, impressions, ctr: impressions > 0 && finite(clicks) ? clicks / impressions : null,
    position: weight ? ranked.reduce((sum, row) => sum + row.position * row.impressions, 0) / weight : null };
}
function delta(before, after) {
  return finite(before) && finite(after) ? after - before : null;
}
export function compareReview(target, totals, pages, controls) {
  const property = target === "property";
  if (property && controls.length) throw new Error("全站属性级批次包含站内对照页，不能以该子集作为独立对照。");
  if (controls.includes(target)) throw new Error("实验页不能同时作为对照页。");
  const byUrl = new Map((pages?.data || []).map(r => [r.key, r]));
  const row = byUrl.get(target);
  const before = property ? totals?.previous : row?.prev;
  const after = property ? totals?.current : row;
  const comparable = rows => rows.length ? { before: summarize(rows.map(r => r?.prev)), after: summarize(rows) } : null;
  const control = comparable([...new Set(controls)].map(url => byUrl.get(url)));
  const notes = [];
  if (!before || !after || after.currentNotReturned || !finite(before.clicks) || !finite(before.impressions)
      || !finite(after.clicks) || !finite(after.impressions)) notes.push("实验对象前后数据不完整，仅列可见读数。");
  if ([before, after].some(r => r && (r.impressions < 100 || r.clicks < 10))) notes.push("展现低于 100 或点击低于 10，归因需复核样本量。");
  if (!control?.before || !control?.after) notes.push("缺少完整可比对照，仅报告实验对象的观察值。");
  function baselineChange(label, previous, current) {
    if (!finite(previous) || !finite(current) || previous <= 0) return null;
    const change = current / previous - 1;
    if (Math.abs(change) >= 0.35 - Number.EPSILON) notes.push(label + "波动达到 35%，核查同期事件。");
    return change;
  }
  function metric(key, label, minimum) {
    const prev = finite(before?.[key]) ? before[key] : null;
    const cur = finite(after?.[key]) ? after[key] : null;
    const change = delta(prev, cur);
    if (prev === null || prev < minimum) notes.push("前期" + label + "不足 " + minimum + " 或缺失，此指标仅列读数及绝对差值。");
    const relativeChange = prev >= minimum && change !== null ? change / prev : null;
    const controlBefore = control?.before?.[key], controlAfter = control?.after?.[key];
    const controlChange = baselineChange("对照组" + label, controlBefore, controlAfter);
    baselineChange("全站" + label, totals?.previous?.[key], totals?.current?.[key]);
    if (control?.before && controlBefore < minimum) notes.push("对照组前期" + label + "不足 " + minimum + "，该指标的相对对照变化留空。");
    const relativeToControl = controlBefore >= minimum && relativeChange !== null && controlChange !== null && controlAfter > 0
      ? (1 + relativeChange) / (1 + controlChange) - 1 : null;
    return { previous: prev, current: cur, change, relativeChange, relativeToControl };
  }
  const clicks = metric("clicks", "点击", 5), impressions = metric("impressions", "展现", 10);
  const ctr = r => r?.impressions > 0 && finite(r.clicks) ? r.clicks / r.impressions : null;
  const ctrChange = delta(ctr(before), ctr(after));
  const rank = r => r?.impressions > 0 && finite(r.position) ? r.position : null;
  const positionPrevious = rank(before), positionCurrent = rank(after);
  return { target, scope: property ? "property" : "page", clicks, impressions,
    ctrPrevious: ctr(before), ctrCurrent: ctr(after), ctrPoints: ctrChange === null ? null : ctrChange * 100,
    positionPrevious, positionCurrent, positionChange: delta(positionPrevious, positionCurrent),
    controlUrls: [...new Set(controls)], control, notes, conclusion: "观察记录，归因待核" };
}
