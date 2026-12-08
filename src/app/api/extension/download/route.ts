import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { buildZipBuffer } from "@/lib/zip";

async function collectFiles(
  dirPath: string,
  zipPrefix: string,
  appOrigin: string
): Promise<Array<{ name: string; data: Buffer }>> {
  const entries: Array<{ name: string; data: Buffer }> = [];
  const items = await fs.readdir(dirPath, { withFileTypes: true });

  for (const item of items) {
    const fullPath = path.join(dirPath, item.name);
    const zipName = `${zipPrefix}/${item.name}`;

    if (item.isDirectory()) {
      entries.push(...(await collectFiles(fullPath, zipName, appOrigin)));
    } else if (item.isFile()) {
      let data = await fs.readFile(fullPath);

      if (item.name === "background.js" && appOrigin) {
        let text = data.toString("utf8");
        if (!text.includes(`"${appOrigin}"`)) {
          text = text.replace(
            "const PREDEFINED_SERVERS = [",
            `const PREDEFINED_SERVERS = [\n  "${appOrigin}",`
          );
          data = Buffer.from(text, "utf8");
        }
      } else if (item.name === "manifest.json" && appOrigin) {
        try {
          const manifest = JSON.parse(data.toString("utf8")) as {
            host_permissions?: string[];
          };
          const originPerm = `${appOrigin}/*`;
          if (
            Array.isArray(manifest.host_permissions) &&
            !manifest.host_permissions.includes(originPerm)
          ) {
            manifest.host_permissions.push(originPerm);
            data = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
          }
        } catch {
          // Keep original manifest if parse fails
        }
      }

      entries.push({ name: zipName, data });
    }
  }
  return entries;
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const forwardedHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const forwardedProto = req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "");
  const appOrigin = forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : req.nextUrl.origin;

  const extDir = path.join(process.cwd(), "extension");
  const entries = await collectFiles(extDir, "leetreviser-extension", appOrigin);

  const zipBuffer = buildZipBuffer(entries);
  return new NextResponse(new Uint8Array(zipBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="leetreviser-extension.zip"',
      "Cache-Control": "no-store",
    },
  });
}
