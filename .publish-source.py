"""Prepare an independent distribution from the reviewed upstream snapshot."""
import json
from pathlib import Path
import re
import subprocess

OWNER = "sj204413148-cpu"
NAME = "learning-coach-workbench"
REPO = f"{OWNER}/{NAME}"
URL = f"https://github.com/{REPO}"


def change(name, transform):
    path = Path(name)
    old = path.read_text(encoding="utf-8")
    new = transform(old)
    if new != old:
        path.write_text(new, encoding="utf-8")


def edit(name, old, new):
    change(name, lambda value: value.replace(old, new))


def remove(name, pattern):
    change(name, lambda value: re.sub(pattern, "", value, flags=re.M | re.S))


for file in (
    ".env.example",
    "backend/app/config.py",
    "backend/tests/test_non_a_security_auth.py",
    "backend/tests/test_notifications.py",
    "desktop/src/runtimePaths.js",
    "desktop/src/runtimePaths.test.js",
    "desktop/src/desktopSecurity.test.js",
    "frontend/src/app/useSourceCodeUrl.test.ts",
    "frontend/src/features/landing/LandingPage.tsx",
    "frontend/src/features/landing/LandingPage.test.tsx",
    "frontend/src/services/updateDisplay.test.ts",
    "scripts/publish_desktop_release.ps1",
    "release-notes-v2.2.0.md",
):
    edit(file, "wlohf/Maieutor", REPO)
    edit(file, f"{URL}.git && cd Maieutor", f"{URL}.git && cd {NAME}")

edit("desktop/src/runtimePaths.test.js", "'xyleisure'", "'example-workspace'")
edit("desktop/src/desktopSecurity.test.js", "mnemox.wlohf.com", "untrusted.example.invalid")
edit("desktop/package.json", '"owner": "wlohf"', f'"owner": "{OWNER}"')
edit("desktop/package.json", '"repo": "Maieutor"', f'"repo": "{NAME}"')

for component in ("backend", "frontend"):
    image = f"ghcr.io/{OWNER}/maieutor-{component}"
    default_tag = "${MAIEUTOR_IMAGE_TAG:-latest}"
    old = f"ghcr.io/wlohf/maieutor-{component}:{default_tag}"
    edit("docker-compose.prebuilt.yml", old, f"{image}:{default_tag}")
edit("docker-compose.public.yml", "primary host: maieutor.com", "set PUBLIC_BASE_URL")
edit("docker-compose.public.yml", '["https://maieutor.com","https://www.maieutor.com"]',
     '["${PUBLIC_BASE_URL:?Set PUBLIC_BASE_URL for public deployment}"]')
edit("docker-compose.public.yml", '"https://maieutor.com"',
     '"${PUBLIC_BASE_URL:?Set PUBLIC_BASE_URL for public deployment}"')

manifest = Path("release-manifest/latest.json")
initial_version = json.loads(manifest.read_text(encoding="utf-8"))["latest_version"]
manifest.write_text(json.dumps({
    "latest_version": initial_version,
    "release_notes": "",
    "release_page": f"{URL}/releases",
    "downloads": {},
}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

remove("frontend/index.html", r'^[ \t]*(?:<meta property="og:url"|<link rel="canonical")[^\n]*\n')
change("frontend/public/robots.txt", lambda value: re.sub(r"^Sitemap: [^\n]+", "", value, flags=re.M).rstrip() + "\n")
Path("frontend/public/sitemap.xml").unlink()

page = "frontend/src/features/landing/LandingPage.tsx"
edit(page, ">('prebuilt')", ">('build')")
edit(page, "启问 Maieutor · maieutor.com · MIT 开源许可证", "学习教练工作台 · MIT 开源许可证")
remove(page, r'^[ \t]*<a href="https://maieutor\.com">[^\n]*\n')
landing_test = "frontend/src/features/landing/LandingPage.test.tsx"
edit(landing_test, """    expect(host.textContent).toContain('docker-compose.prebuilt.yml')

    await act(async () => findButton('本地源码构建').click())
    expect(host.textContent).toContain('up -d --build')""", """    expect(host.textContent).toContain('up -d --build')

    await act(async () => findButton('预构建').click())
    expect(host.textContent).toContain('docker-compose.prebuilt.yml')""")

connection = "frontend/src/features/settings/sections/ModelConnection.tsx"
remove(connection, r'^      <div className=\{s\.selfHostPromo\}>.*?^      </div>\n')
edit(connection, "ChevronDown, ExternalLink, KeyRound", "ChevronDown, KeyRound")
edit("frontend/src/features/settings/sections/AISection.test.tsx", """  const promoLink = host.querySelector<HTMLAnchorElement>('a[href="https://api.xyleisure.site/"]')
  expect(promoLink).toBeTruthy()
""", "")
remove("frontend/src/features/settings/sections/modelConnection.module.css",
       r'^\.selfHost(?:Promo|Text|Link)(?::hover)? \{[^\}]+\}\n')
locale = "frontend/src/i18n/en-US.json"
edit(locale, "启问 Maieutor · maieutor.com · MIT 开源许可证", "学习教练工作台 · MIT 开源许可证")
edit(locale, "Maieutor · maieutor.com · MIT License", "Learning Coach Workbench · MIT License")
remove(locale, r'^  "作者自建 Sub2 站点自荐：欢迎体验个人搭建的模型聚合中转站":[^\n]*\n')
json.loads(Path(locale).read_text(encoding="utf-8"))

for name, title, deploy_heading in (
    ("README.md", "学习教练工作台", "### 源码构建"),
    ("README.en.md", "Learning Coach Workbench", "### Build from Source"),
):
    edit(name, "wlohf/Maieutor", REPO)
    edit(name, f"{URL}.git && cd Maieutor", f"{URL}.git && cd {NAME}")
    change(name, lambda value: re.sub(r"^# .*Maieutor[^\n]*$", f"# {title}", value, count=1, flags=re.M))
    remove(name, r'^\[[^]\n]+\]\(https://maieutor\.com\) · \[[^]\n]+\]\([^\n)]+\) · (?=\[)')
    change(name, lambda value: re.sub(
        r"^### (?:方式一：|Option 1:).*?^### (?:方式三：|Option 3:)[^\n]*",
        deploy_heading, value, count=1, flags=re.M | re.S,
    ))
    if name == "README.md":
        edit(name, "### 方式四：本地开发环境运行", "### 开发环境")
        edit(name, "## 文档与贡献", """## 文档与贡献

这是独立发布的源码仓库，沿用 Maieutor 的 MIT 许可证。自部署请使用上面的源码构建步骤。""")
    else:
        edit(name, "### Option 4: Local Development Setup", "### Local Development")
        edit(name, "## Documentation & Contributing", """## Documentation & Contributing

This is an independent source distribution of the MIT-licensed Maieutor project. Use the source-build steps above to self-host.""")
    remove(name, r'^\[!\[Docker\][^\n]+\n')

for name in (
    "docs/branding-migration.md",
    "docs/evaluation/chatgpt-mcp-live-poc.md",
    "docs/updates/2026/2026-09-04_mnemox-v2-knowledge-lab-cloud-deploy.md",
    "docs/updates/2026/2026-10-07_core-beta-release.md",
    "docs/updates/2026/2026-10-10_prelaunch-fix-plan.md",
    "scripts/release_goal_resume_safe.sh",
    "scripts/release_p012_safe.sh",
    "scripts/release_runtime_v74_safe.sh",
    "scripts/release_v21_safe.sh",
):
    Path(name).unlink()

tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
for name in tracked:
    path = Path(name)
    if path.suffix != ".md" or not path.is_file():
        continue
    def clean_history(value):
        value = re.sub(r"\[([^]\n]+)\]\(https://github\.com/wlohf/[^)\n]+\)", r"\1", value)
        value = re.sub(r"\[([^]\n]+)\]\((?:evaluation/)?chatgpt-mcp-live-poc\.md\)", r"\1", value)
        return value.replace("https://mnemox.wlohf.com", "https://learning.example.invalid")
    change(name, clean_history)
