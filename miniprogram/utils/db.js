// 统一数据访问层：
// - 有云开发环境：优先使用云函数/云数据库（openid 做用户主键）
// - 游客模式/无云环境：自动降级到本地 storage，方便开发联调与演示
const USERS_COLLECTION = "users"
const ACTIVITIES_COLLECTION = "activities"

function hasCloud() {
  return !!(wx.cloud && wx.cloud.database && wx.cloud.callFunction)
}

// 典型的云开发权限/未开通错误（开发者工具未绑定云环境时常见）
function isCloudPermissionError(e) {
  const errCode = e && (e.errCode || e.errcode)
  const errMsg = (e && (e.errMsg || e.message)) || ""
  if (errCode === -601034) return true
  return /没有权限|请先开通云开发|云托管/.test(String(errMsg))
}

// 云函数 activity 的统一调用入口
async function callActivity(action, data) {
  const res = await wx.cloud.callFunction({
    name: "activity",
    data: { action, ...data }
  })
  return (res && res.result) || {}
}

function getDb() {
  if (!hasCloud()) return null
  return wx.cloud.database()
}

function getStoredOpenId() {
  return wx.getStorageSync("openId") || ""
}

function setStoredOpenId(openId) {
  wx.setStorageSync("openId", openId)
}

async function getOpenId() {
  const cached = getStoredOpenId()
  if (cached) return cached

  // 正常情况下通过云函数 login 获取真实 openid
  if (hasCloud()) {
    try {
      const res = await wx.cloud.callFunction({ name: "login" })
      const openId = res && res.result && res.result.openid
      if (openId) {
        setStoredOpenId(openId)
        return openId
      }
    } catch (e) {}
  }

  // 游客/无云环境：生成一个稳定的 mockOpenId（同一设备同一份缓存内保持不变）
  const mock = wx.getStorageSync("mockOpenId") || `mock_${Date.now()}_${Math.random().toString(16).slice(2)}`
  wx.setStorageSync("mockOpenId", mock)
  setStoredOpenId(mock)
  return mock
}

function storageRead(key, fallbackValue) {
  const raw = wx.getStorageSync(key)
  if (raw === "" || raw === null || raw === undefined) return fallbackValue
  return raw
}

function storageWrite(key, value) {
  wx.setStorageSync(key, value)
}

function nowMs() {
  return Date.now()
}

function normalizeActivity(activity) {
  const a = { ...activity }
  // 本地存储时需要有可用的 id；云端写入后会返回 _id，这里用于兜底
  if (!a._id) a._id = `a_${Date.now()}_${Math.random().toString(16).slice(2)}`
  if (!a.createdAt) a.createdAt = nowMs()
  return a
}

async function ensureLogin() {
  const openId = await getOpenId()
  const user = await getUserByOpenId(openId)
  return user || null
}

async function getUserByOpenId(openId) {
  const db = getDb()
  if (db) {
    try {
      const doc = await db.collection(USERS_COLLECTION).doc(openId).get()
      return { ...doc.data, _id: openId }
    } catch (e) {
      if (!isCloudPermissionError(e)) return null
    }
  }

  const users = storageRead("users", {})
  return users[openId] ? { ...users[openId], _id: openId } : null
}

async function upsertUser(user) {
  const openId = await getOpenId()
  const payload = { ...user, updatedAt: nowMs() }
  const db = getDb()
  if (db) {
    try {
      await db.collection(USERS_COLLECTION).doc(openId).set({ data: { ...payload, createdAt: nowMs() } })
      return { ...payload, _id: openId }
    } catch (e) {
      // 没有权限/未开通云开发时直接走本地；否则尝试 update（兼容已存在用户）
      if (isCloudPermissionError(e)) {
      } else {
        try {
          await db.collection(USERS_COLLECTION).doc(openId).update({ data: payload })
          return { ...payload, _id: openId }
        } catch (e2) {
          if (!isCloudPermissionError(e2)) throw e2
        }
      }
    }
  }

  const users = storageRead("users", {})
  const existing = users[openId] || {}
  users[openId] = { ...existing, ...payload, createdAt: existing.createdAt || nowMs() }
  storageWrite("users", users)
  return { ...users[openId], _id: openId }
}

async function createActivity(activity) {
  const db = getDb()
  const payload = normalizeActivity(activity)

  if (db) {
    try {
      const { activity: created } = await callActivity("create", { activity: payload })
      return created
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  // 本地存储需要补齐 createdByOpenId 与默认状态
  const openId = await getOpenId()
  const localPayload = normalizeActivity({
    ...activity,
    createdByOpenId: openId,
    status: "WAITING"
  })
  const list = storageRead("activities", [])
  list.unshift(localPayload)
  storageWrite("activities", list)
  return localPayload
}

async function listActivities(query) {
  const db = getDb()
  const q = query || {}

  if (db) {
    try {
      const { activities } = await callActivity("list", { query: q })
      return activities || []
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  // 本地列表过滤逻辑与云端保持一致
  const openId = await getOpenId()
  let list = storageRead("activities", [])
  if (q.createdByMe) list = list.filter((a) => a.createdByOpenId === openId)
  if (q.appliedByMe) list = list.filter((a) => a.runnerOpenId === openId)
  if (q.statusIn && q.statusIn.length) list = list.filter((a) => q.statusIn.includes(a.status))
  if (q.onlyJoinable) list = list.filter((a) => a.status === "WAITING")
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return list.slice(0, 50)
}

async function getActivityById(activityId) {
  const db = getDb()
  if (db) {
    try {
      const { activity } = await callActivity("get", { activityId })
      return activity
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const list = storageRead("activities", [])
  return list.find((a) => a._id === activityId) || null
}

async function updateActivity(activityId, patch) {
  const db = getDb()
  const payload = { ...patch, updatedAt: nowMs() }

  if (db) {
    try {
      await db.collection(ACTIVITIES_COLLECTION).doc(activityId).update({ data: payload })
      const doc = await db.collection(ACTIVITIES_COLLECTION).doc(activityId).get()
      return doc.data
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const list = storageRead("activities", [])
  const idx = list.findIndex((a) => a._id === activityId)
  if (idx === -1) throw new Error("活动不存在")
  list[idx] = { ...list[idx], ...payload }
  storageWrite("activities", list)
  return list[idx]
}

async function applyToActivity(activityId, runnerInfo) {
  const db = getDb()
  if (db) {
    try {
      const { activity } = await callActivity("apply", { activityId, runnerInfo })
      return activity
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const openId = await getOpenId()
  const activity = await getActivityById(activityId)
  if (!activity) throw new Error("活动不存在")
  if (activity.status !== "WAITING") throw new Error("活动当前不可加入")
  if (activity.runnerOpenId) throw new Error("活动已被申请")

  return updateActivity(activityId, {
    status: "PENDING_CONTACT",
    runnerOpenId: openId,
    runnerNickName: runnerInfo.nickName || "",
    runnerPhone: runnerInfo.phone || "",
    runnerAppliedAt: nowMs()
  })
}

async function withdrawApplication(activityId) {
  const db = getDb()
  if (db) {
    try {
      const { activity } = await callActivity("withdraw", { activityId })
      return activity
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const openId = await getOpenId()
  const activity = await getActivityById(activityId)
  if (!activity) throw new Error("活动不存在")
  if (activity.runnerOpenId !== openId) throw new Error("无权操作")
  if (activity.status !== "PENDING_CONTACT") throw new Error("当前状态不可撤回")

  return updateActivity(activityId, {
    status: "WAITING",
    runnerOpenId: "",
    runnerNickName: "",
    runnerPhone: "",
    runnerAppliedAt: 0
  })
}

async function confirmMatched(activityId) {
  const db = getDb()
  if (db) {
    try {
      const { activity } = await callActivity("confirmMatched", { activityId })
      return activity
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const openId = await getOpenId()
  const activity = await getActivityById(activityId)
  if (!activity) throw new Error("活动不存在")
  if (activity.createdByOpenId !== openId) throw new Error("无权操作")
  if (activity.status !== "PENDING_CONTACT") throw new Error("当前状态不可确认")

  return updateActivity(activityId, {
    status: "MATCHED",
    matchedAt: nowMs()
  })
}

async function cancelActivity(activityId) {
  const db = getDb()
  if (db) {
    try {
      const { activity } = await callActivity("cancel", { activityId })
      return activity
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const openId = await getOpenId()
  const activity = await getActivityById(activityId)
  if (!activity) throw new Error("活动不存在")
  if (activity.createdByOpenId !== openId) throw new Error("无权操作")
  if (activity.status === "COMPLETED" || activity.status === "CANCELED") throw new Error("活动不可取消")

  return updateActivity(activityId, {
    status: "CANCELED",
    canceledAt: nowMs()
  })
}

async function autoCompleteIfNeeded(activityId) {
  const db = getDb()
  if (db) {
    try {
      const { activity } = await callActivity("autoComplete", { activityId })
      return activity
    } catch (e) {
      if (!isCloudPermissionError(e)) throw e
    }
  }

  const activity = await getActivityById(activityId)
  if (!activity) return null
  if (activity.status !== "MATCHED") return activity
  if (!activity.startTime) return activity
  if (activity.startTime > nowMs()) return activity
  return updateActivity(activityId, { status: "COMPLETED", completedAt: nowMs() })
}

module.exports = {
  getOpenId,
  ensureLogin,
  getUserByOpenId,
  upsertUser,
  createActivity,
  listActivities,
  getActivityById,
  applyToActivity,
  withdrawApplication,
  confirmMatched,
  cancelActivity,
  autoCompleteIfNeeded
}
