// 請假時數工具：跨天請假只計算「行事曆工作日」，每個工作日 8 小時。
// 若行事曆沒有該日期的資料，退回以「週一至週五」判斷。

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * 載入日期區間內的行事曆，回傳 Map<'YYYY-MM-DD', boolean(is_workday)>
 */
async function loadWorkdayMap(db, startDate, endDate) {
  const map = new Map();
  if (!startDate || !endDate) return map;
  try {
    const rows = await db.calendarDay.findMany({
      where: { date: { gte: startDate, lte: endDate } },
      select: { date: true, is_workday: true }
    });
    rows.forEach((r) => map.set(r.date, !!r.is_workday));
  } catch (e) {
    console.warn('[leaveHours] 載入行事曆失敗，改用週一至週五判斷:', e.message);
  }
  return map;
}

/**
 * 依一批請假單的最早開始日與最晚結束日載入行事曆
 */
async function loadWorkdayMapForRequests(db, requests) {
  let min = null;
  let max = null;
  (requests || []).forEach((r) => {
    if (!r || !r.start_date || !r.end_date) return;
    if (min === null || r.start_date < min) min = r.start_date;
    if (max === null || r.end_date > max) max = r.end_date;
  });
  return loadWorkdayMap(db, min, max);
}

function isWorkday(wdMap, dateStr, dateObj) {
  if (wdMap && wdMap.has(dateStr)) return wdMap.get(dateStr);
  const dow = dateObj.getDay();
  return dow !== 0 && dow !== 6;
}

/**
 * 跨天請假的時數：起訖日(含)之間的工作日數 × 8
 */
function workdayHoursBetween(startDate, endDate, wdMap) {
  try {
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    const cur = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    let count = 0;
    let guard = 0;
    while (cur <= end && guard < 800) {
      if (isWorkday(wdMap, fmt(cur), cur)) count += 1;
      cur.setDate(cur.getDate() + 1);
      guard += 1;
    }
    return count * 8;
  } catch (e) {
    return 0;
  }
}

module.exports = { loadWorkdayMap, loadWorkdayMapForRequests, workdayHoursBetween };
