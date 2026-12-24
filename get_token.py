#!/usr/bin/env python3
# 从青龙只读数据库里取 jlyh 环境变量（refreshToken&deviceSN），供 systemd 服务注入
# 只读打开，不打印任何凭据；出错时返回非零
import os
import sqlite3
import sys

DB = os.environ.get("QINGLONG_DB", "/opt/docker/qinglong/ql/db/database.sqlite")

def main():
    try:
        con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
        cur = con.cursor()
        cur.execute(
            "SELECT value FROM Envs WHERE name='jlyh' ORDER BY updatedAt DESC LIMIT 1"
        )
        row = cur.fetchone()
        if row and row[0]:
            sys.stdout.write(row[0])
            return 0
    except Exception as e:  # noqa: BLE001
        print(f"read qinglong db failed: {e}", file=sys.stderr)
    return 1

if __name__ == "__main__":
    raise SystemExit(main())
