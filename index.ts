import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const candidates = process.platform === "win32"
  ? [
      process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "OpenCode-Standalone", "bin", "opencode.exe"),
      process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "OpenCode", "bin", "opencode.exe"),
      process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "OpenCode", "bin", "opencode-2.6.5.exe"),
    ]
  : process.platform === "linux"
    ? [
        join(homedir(), ".local", "share", "opencode-standalone", "bin", "opencode"),
        join(homedir(), ".local", "bin", "opencode"),
      ]
    : []

const executable = candidates.find((candidate): candidate is string => Boolean(candidate && existsSync(candidate)))

if (!executable) {
  console.error("OpenCode CLI was not found. Install it with the command in README.md, then run `bun run start` again.")
  process.exitCode = 1
} else {
  const child = spawn(executable, process.argv.slice(2), {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
  })

  const exitCode = await new Promise<number>((resolve) => {
    child.once("error", (error) => {
      console.error(`Could not start OpenCode: ${error.message}`)
      resolve(1)
    })
    child.once("exit", (code) => resolve(code ?? 1))
  })

  process.exitCode = exitCode
}
