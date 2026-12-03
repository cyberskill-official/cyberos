// POST {code, deviceName} — no session; exchanges the one-time code for a device token (returned once, hash stored).
import { NextResponse } from "next/server";
import { transitionClient } from "@/db/server";
import { hashToken, newToken, pairDevice } from "@/domain/connector";
import { requireText } from "@/domain/membership";
import { handle, json } from "../../../_lib";
export const POST = (req: Request) => handle(req, async () => {
  const b = await json(req); const token = newToken();
  const r = await pairDevice(transitionClient(), requireText(b.code, "code", 32).toUpperCase(), requireText(b.deviceName, "deviceName", 100), hashToken(token));
  return NextResponse.json({ ...r, device_token: token, note: "store in the OS keychain; shown once" }, { status: 201, headers: { "cache-control": "no-store" } });
});
