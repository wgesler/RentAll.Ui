import json, os, subprocess

def git(*args):
    return subprocess.check_output(["git", *args]).decode().strip()

def read_version(ref):
    obj = json.loads(git("show", ref + ":version.json"))
    pair = obj["major"], obj["minor"]

    if any(type(n) is not int or n < 0 for n in pair):
        raise ValueError("Major and minor must be nonnegative integers")

    return pair

if git("rev-parse", "--is-shallow-repository") != "false":
    raise RuntimeError("Full Git history required")

pair = read_version("HEAD")
base = None

for rev in git("log", "--first-parent", "--format=%H",
               "HEAD", "--", "version.json").splitlines():

    if not git("ls-tree", "--name-only", rev, "--", "version.json"):
        break

    if read_version(rev) != pair:
        break

    base = rev

if not base:
    raise RuntimeError("Missing release boundary")

count = git("rev-list", "--first-parent", "--count", base + "..HEAD")

version = f"{pair[0]}.{pair[1]}.{count}"

print("RentAll Version:", version)

if os.getenv("GITHUB_ENV"):
    with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as out:
        print("RENTALL_VERSION=" + version, file=out)
