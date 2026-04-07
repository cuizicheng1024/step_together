function toRad(value) {
  return (value * Math.PI) / 180
}

// 使用 Haversine 公式计算两点球面距离（单位：公里）
function haversineDistanceKm(a, b) {
  if (!a || !b) return null
  const R = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const sin1 = Math.sin(dLat / 2)
  const sin2 = Math.sin(dLng / 2)
  const c = 2 * Math.asin(Math.sqrt(sin1 * sin1 + Math.cos(lat1) * Math.cos(lat2) * sin2 * sin2))
  return R * c
}

// 统一距离展示：<1km 显示米，否则保留 1 位小数
function formatDistance(distanceKm) {
  if (distanceKm === null || distanceKm === undefined) return ""
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)}m`
  return `${distanceKm.toFixed(1)}km`
}

module.exports = {
  haversineDistanceKm,
  formatDistance
}
