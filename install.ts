import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { chmod, copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { homedir, tmpdir } from "node:os"
import { isAbsolute, join, relative, resolve } from "node:path"

const version = "2.6.5"

type ReleaseAsset = { name: string; sha256: string; archive: "zip" | "tar.gz" }

const windowsAssets: Record<string, ReleaseAsset> = {
  x64: {
    name: "opencode-windows-x64-baseline.zip",
    sha256: "4a0d895189091b838c6192cc4abf7db3ea3734cb35b362ba2ddf100c22c67309",
    archive: "zip",
  },
  arm64: {
    name: "opencode-windows-arm64.zip",
    sha256: "f72af2930294641ccf542c5a27a12ef11fbe71a53e328d9ba4aaf9670fb67630",
    archive: "zip",
  },
}

const linuxAssets: Record<string, ReleaseAsset> = {
  x64: {
    name: "opencode-linux-x64-baseline.tar.gz",
    sha256: "cf5c94301005eb2691aa526a1fb5f2295ad87cea960b8c10af1efa3e0857c668",
    archive: "tar.gz",
  },
  arm64: {
    name: "opencode-linux-arm64.tar.gz",
    sha256: "4e0eff937a94ea45a354ad91b8de361893e339b6dd8ee75551f2f4ced71bcb00",
    archive: "tar.gz",
  },
}

const linuxMuslX64: ReleaseAsset = {
  name: "opencode-linux-x64-musl.tar.gz",
  sha256: "d96aabf6de7f2cb4b2b80dd4124e2b2d57e23960f672cf051e7875cb0b3865aa",
  archive: "tar.gz",
}

function fail(message: string): never {
  throw new Error(message)
}

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: "utf8", stdio: "inherit" })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} exited with code ${result.status ?? "unknown"}`)
}

async function sha256(path: string) {
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest("hex")
}

async function findFile(directory: string, name: string): Promise<string | undefined> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isFile() && entry.name === name) return path
    if (entry.isDirectory()) {
      const found = await findFile(path, name)
      if (found) return found
    }
  }
}

async function addWindowsBinToPath(directory: string) {
  const value = `'${directory.replaceAll("'", "''")}'`
  const script = `$dir=${value}; $old=[Environment]::GetEnvironmentVariable('Path','User'); $items=@($old -split ';' | ForEach-Object { $_.Trim() }); if (-not ($items -contains $dir)) { $next=if ([string]::IsNullOrWhiteSpace($old)) { $dir } else { $dir+';'+$old.Trim(';') }; [Environment]::SetEnvironmentVariable('Path',$next,'User') }`
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8" })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error("Could not add OpenCode to the user PATH.")
}

async function addLinuxBinToPath(directory: string) {
  const profile = join(homedir(), ".profile")
  const line = 'export PATH="$HOME/.local/share/opencode-standalone/bin:$PATH"'
  let content = ""
  try {
    content = await readFile(profile, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  if (!content.includes(line)) await writeFile(profile, `${content.trimEnd()}\n${line}\n`, "utf8")
  process.env.PATH = `${directory}${process.env.PATH ? `:${process.env.PATH}` : ""}`
}

async function main() {
  const platform = process.platform
  const arch = process.arch
  let asset: ReleaseAsset

  if (platform === "win32") {
    const selected = windowsAssets[arch]
    if (!selected) fail(`Windows ${arch} is not supported by this release.`)
    asset = selected
  } else if (platform === "linux") {
    const selected = linuxAssets[arch]
    if (!selected) fail(`Linux ${arch} is not supported by this release.`)
    let alpine = false
    try {
      await Bun.file("/etc/alpine-release").text()
      alpine = true
    } catch {}
    if (alpine && arch === "arm64") fail("OpenCode v2.6.5 does not publish an Alpine ARM64 CLI archive.")
    asset = alpine ? linuxMuslX64 : selected
  } else {
    fail("This installer supports Windows and Linux.")
  }

  const temporaryDirectory = await mkdtemp(join(tmpdir(), "opencode-install-"))
  const archivePath = join(temporaryDirectory, asset.name)
  const extractDirectory = join(temporaryDirectory, "unpacked")

  try {
    const url = `https://github.com/anomalyco/opencode/releases/download/v${version}/${asset.name}`
    console.log(`Downloading official OpenCode v${version} for ${platform} ${arch}...`)
    const downloader = platform === "win32" ? "curl.exe" : "curl"
    run(downloader, ["--fail", "--location", "--retry", "3", "--connect-timeout", "30", "--output", archivePath, url])

    const actualHash = await sha256(archivePath)
    if (actualHash !== asset.sha256) fail(`SHA-256 check failed for ${asset.name}.`)

    await mkdir(extractDirectory, { recursive: true })
    if (asset.archive === "zip") {
      const escapedArchive = archivePath.replaceAll("'", "''")
      const escapedOutput = extractDirectory.replaceAll("'", "''")
      run("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Expand-Archive -LiteralPath '${escapedArchive}' -DestinationPath '${escapedOutput}' -Force`,
      ])
    } else {
      run("tar", ["-xzf", archivePath, "-C", extractDirectory])
    }

    const executableName = platform === "win32" ? "opencode.exe" : "opencode"
    const extractedExecutable = await findFile(extractDirectory, executableName)
    if (!extractedExecutable) fail(`The release archive did not contain ${executableName}.`)

    const installDirectory = platform === "win32"
      ? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "OpenCode-Standalone", "bin")
      : join(homedir(), ".local", "share", "opencode-standalone", "bin")
    await mkdir(installDirectory, { recursive: true })
    const installedExecutable = join(installDirectory, executableName)
    await copyFile(extractedExecutable, installedExecutable)
    if (platform === "linux") await chmod(installedExecutable, 0o755)

    if (platform === "win32") await addWindowsBinToPath(installDirectory)
    else await addLinuxBinToPath(installDirectory)

    const checked = spawnSync(installedExecutable, ["--version"], { encoding: "utf8" })
    if (checked.error || checked.status !== 0) throw checked.error ?? new Error("The installed OpenCode binary did not start.")

    console.log(`Installed ${checked.stdout.trim()}.`)
    console.log("Open a new terminal and run: opencode")
    console.log("OpenCode keeps its normal setup, model selection, credentials, and MCP configuration.")
  } finally {
    const tempRoot = resolve(tmpdir())
    const target = resolve(temporaryDirectory)
    const relativePath = relative(tempRoot, target)
    if (relativePath && !relativePath.startsWith("..") && !isAbsolute(relativePath)) {
      await rm(target, { recursive: true, force: true })
    }
  }
}

await main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`OpenCode installer: ${message}`)
  process.exitCode = 1
})
