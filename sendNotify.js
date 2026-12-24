// 占位实现：jlyh.js 在 Notify>0 时会 require('./sendNotify') 并调用 sendNotify(name, msg)。
// 本机用 systemd + journald 记录日志，不需要额外推送渠道，因此这里只写 stderr 不抛错。
// 若以后要接 Server酱 / PushPlus 等，在这里实现即可。
async function sendNotify(name, msg) {
    if (!msg) return;
    process.stderr.write(`[notify] ${name}: ${msg}\n`);
}
module.exports = { sendNotify };
