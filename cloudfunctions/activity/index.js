const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

function nowMs() {
  return Date.now()
}

// 读取活动详情（云端以 activities 集合存储）
async function getDoc(id) {
  const doc = await db.collection("activities").doc(id).get()
  return doc.data
}

// 云函数统一入口：通过 event.action 路由到各个操作
// 权限控制要点：
// - createdByOpenId 只能由创建者修改/取消/确认
// - runnerOpenId 只能由申请者撤回
exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const openId = wxContext.OPENID
  const action = event && event.action

  if (action === "create") {
    const payload = event.activity || {}
    const data = {
      ...payload,
      createdByOpenId: openId,
      status: "WAITING",
      createdAt: nowMs(),
      updatedAt: nowMs()
    }
    const res = await db.collection("activities").add({ data })
    return { activity: { ...data, _id: res._id } }
  }

  if (action === "list") {
    const q = event.query || {}
    let col = db.collection("activities")
    // 我的发布/我的报名/状态过滤/只看可加入（WAITING）
    if (q.createdByMe) col = col.where({ createdByOpenId: openId })
    if (q.appliedByMe) col = col.where({ runnerOpenId: openId })
    if (q.statusIn && q.statusIn.length) col = col.where({ status: _.in(q.statusIn) })
    if (q.onlyJoinable) col = col.where({ status: "WAITING" })
    const res = await col.orderBy("createdAt", "desc").limit(50).get()
    return { activities: res.data || [] }
  }

  if (action === "get") {
    const activityId = event.activityId
    if (!activityId) throw new Error("缺少activityId")
    const activity = await getDoc(activityId)
    return { activity }
  }

  if (action === "apply") {
    const activityId = event.activityId
    const runnerInfo = event.runnerInfo || {}
    if (!activityId) throw new Error("缺少activityId")
    const activity = await getDoc(activityId)
    if (!activity) throw new Error("活动不存在")
    if (activity.status !== "WAITING") throw new Error("活动当前不可加入")
    if (activity.runnerOpenId) throw new Error("活动已被申请")

    // 申请加入：写入 runner 信息，并进入“待联络确认”
    await db
      .collection("activities")
      .doc(activityId)
      .update({
        data: {
          status: "PENDING_CONTACT",
          runnerOpenId: openId,
          runnerNickName: runnerInfo.nickName || "",
          runnerPhone: runnerInfo.phone || "",
          runnerAppliedAt: nowMs(),
          updatedAt: nowMs()
        }
      })
    return { activity: await getDoc(activityId) }
  }

  if (action === "withdraw") {
    const activityId = event.activityId
    if (!activityId) throw new Error("缺少activityId")
    const activity = await getDoc(activityId)
    if (!activity) throw new Error("活动不存在")
    if (activity.runnerOpenId !== openId) throw new Error("无权操作")
    if (activity.status !== "PENDING_CONTACT") throw new Error("当前状态不可撤回")

    // 撤回申请：清空 runner 信息，回到“待同行”
    await db
      .collection("activities")
      .doc(activityId)
      .update({
        data: {
          status: "WAITING",
          runnerOpenId: "",
          runnerNickName: "",
          runnerPhone: "",
          runnerAppliedAt: 0,
          updatedAt: nowMs()
        }
      })
    return { activity: await getDoc(activityId) }
  }

  if (action === "confirmMatched") {
    const activityId = event.activityId
    if (!activityId) throw new Error("缺少activityId")
    const activity = await getDoc(activityId)
    if (!activity) throw new Error("活动不存在")
    if (activity.createdByOpenId !== openId) throw new Error("无权操作")
    if (activity.status !== "PENDING_CONTACT") throw new Error("当前状态不可确认")

    // 志愿者确认已联络：进入“匹配成功待出行”
    await db
      .collection("activities")
      .doc(activityId)
      .update({
        data: {
          status: "MATCHED",
          matchedAt: nowMs(),
          updatedAt: nowMs()
        }
      })
    return { activity: await getDoc(activityId) }
  }

  if (action === "cancel") {
    const activityId = event.activityId
    if (!activityId) throw new Error("缺少activityId")
    const activity = await getDoc(activityId)
    if (!activity) throw new Error("活动不存在")
    if (activity.createdByOpenId !== openId) throw new Error("无权操作")
    if (activity.status === "COMPLETED" || activity.status === "CANCELED") throw new Error("活动不可取消")

    // 志愿者取消活动：进入“已取消”
    await db
      .collection("activities")
      .doc(activityId)
      .update({
        data: {
          status: "CANCELED",
          canceledAt: nowMs(),
          updatedAt: nowMs()
        }
      })
    return { activity: await getDoc(activityId) }
  }

  if (action === "autoComplete") {
    const activityId = event.activityId
    if (!activityId) throw new Error("缺少activityId")
    const activity = await getDoc(activityId)
    if (!activity) throw new Error("活动不存在")
    if (activity.status !== "MATCHED") return { activity }
    if (!activity.startTime) return { activity }
    if (activity.startTime > nowMs()) return { activity }

    // 到点自动完成：MATCHED 且开始时间已过
    await db
      .collection("activities")
      .doc(activityId)
      .update({
        data: {
          status: "COMPLETED",
          completedAt: nowMs(),
          updatedAt: nowMs()
        }
      })
    return { activity: await getDoc(activityId) }
  }

  throw new Error("未知action")
}
