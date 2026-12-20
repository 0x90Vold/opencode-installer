# OpenCode Installer

ตัวติดตั้ง OpenCode CLI จากโปรเจกต์ทางการ [anomalyco/opencode](https://github.com/anomalyco/opencode) สำหรับ Windows และ Linux โปรเจกต์นี้ใช้ OpenCode ตามปกติ โดยไม่ตั้งค่า provider หรือโมเดลให้ล่วงหน้า

## ติดตั้ง

ต้องติดตั้ง [Bun](https://bun.sh/) ก่อน แล้วใช้ URL เดียวกันนี้บน Windows หรือ Linux

### Windows PowerShell

```powershell
irm https://raw.githubusercontent.com/0x90Vold/opencode-installer/main/install.ts | bun run -
```

### Linux

```sh
curl -fsSL https://raw.githubusercontent.com/0x90Vold/opencode-installer/main/install.ts | bun run -
```

สคริปต์ดาวน์โหลด OpenCode CLI v2.6.5 จาก GitHub Releases ทางการ ตรวจ SHA-256 แล้วติดตั้งในโฟลเดอร์ผู้ใช้ เพิ่มโฟลเดอร์นั้นเข้า PATH และตรวจว่าโปรแกรมเปิดได้

เปิด terminal ใหม่แล้วรัน:

```sh
opencode
```

เลือกผู้ให้บริการและโมเดลในหน้าจอ OpenCode ได้เอง ใช้ `/connect` เพื่อเพิ่ม API key, `/model` เพื่อเลือกโมเดล และ `/mcps` เพื่อดู MCP ที่ตั้งค่าไว้

## โฟลเดอร์ที่ติดตั้ง

- Windows: `%LOCALAPPDATA%\OpenCode-Standalone\bin`
- Linux: `~/.local/share/opencode-standalone/bin`

## ซอร์ส OpenCode

ซอร์สจาก repository ทางการอยู่ใน [`src/opencode`](./src/opencode) เป็น Git submodule ที่ pin ไว้กับ tag `v2.6.5` ตัวติดตั้งใช้ binary release ทางการที่ตรงกับระบบปฏิบัติการและสถาปัตยกรรม

ถ้าจะ clone โปรเจกต์พร้อมซอร์ส submodule:

```sh
git clone --recurse-submodules https://github.com/0x90Vold/opencode-installer.git
```

## เปิดจาก workspace นี้

ติดตั้ง Bun และ OpenCode ก่อน แล้วรัน:

```sh
bun run start
```

คำสั่งนี้เปิด OpenCode ใน workspace ปัจจุบันและส่ง argument ต่อให้ CLI โดยไม่เปลี่ยน config, provider, credential หรือ MCP ของ OpenCode

## รองรับ

- Windows x64 และ ARM64
- Linux x64 และ ARM64
- Linux Alpine x64 (musl)
