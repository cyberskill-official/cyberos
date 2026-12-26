# Runner operator guide

This guide is for the person who runs the reference runner, `cyberos runner`, on a host that the organization runs: the runner operator. It also says what the organization owner (S) does for the runner. It follows spec section 31 (REQ-RUN-01 to REQ-RUN-08, AC-RUN-01) and REQ-MERGE-03, plan section 29 and plan section 31 "The agent merge path" item 8, ADR-019 points 4 and 5, and task T-RUN01-04 (tasks v0.46). Revision v0.31 (DEC-522 to DEC-525) and revision v0.32 (DEC-529) give the newest rules. The code is `app/cli/runner.mjs`, `app/cli/runner_isolation.mjs`, `app/cli/runner_merge.mjs` and `app/cli/runner_github.mjs`. Each command and each config key below is one that this code reads.

**What a runner does.** A runner takes work items from CyberOS under one agent account. For each work item it runs a headless coding agent in a worktree of its own. Then it makes and signs the commit, pushes the branch and opens a pull request. It starts an independent review session for each head commit, and it merges by the agent merge rule where REQ-RUN-01 allows. It writes its results back as progress and evidence for a person to assess. It never approves or accepts anything (REQ-RUN-01).

**Where it runs.** A runner runs on a host that the organization runs: a cloud machine, an office machine, or its code host's CI (REQ-RUN-06). CyberSkill runs only its own runner, on a host that Stephen approves as spending. CyberOS and CyberSkill host no runner for customers. A runner host is not a host of CyberOS.

## 1. What S does first

S does these steps in the application, as the organization owner. The runner operator cannot do them.

1. Register the agent account on the Organization screen. Rotate its credential there ("Rotate the credential of ..."), and give the credential (`cyos_svc_...`) to the runner operator by a private channel. The application shows the credential once.
2. Add the agent account as a member of each project that the runner works on.
3. On the Runners screen, panel "A runner and its caps", choose the agent account, name the runner, and set the daily cap and the monthly cap in USD. No run starts while a cap is not set (`agent:runner_caps_unset`). One agent account has one runner (REQ-RUN-07).
4. Choose the runner's AI profile. It must be a profile of S's catalog, evaluated and enabled as any profile is (REQ-RUN-04). Before S names the profile, S confirms that the provider's own spending limit on the runner's AI key is no higher than the daily cap. The screen asks for this confirmation (`agent:runner_limit_not_confirmed`). Without an enabled profile, the runner claims nothing (`agent:runner_profile_not_enabled`).
5. Make the runner's code-host token (section 2) and register the runner's signing key (section 3).

S or the approver of the project makes a work item on the Runners screen, panel "Make a work item". It names the project, the repository, its base branch, the approved task and the instructions. A work item is heavy unless its maker marks it light (REQ-RUN-07).

## 2. The code-host token

The runner pushes with its own code-host token (REQ-RUN-02, ADR-019 point 5). On GitHub, make it as a fine-grained personal access token of the agent account. Select only the repositories that the runner works on. Set an expiry date, and replace the token before it ends. S gives the token to the runner operator by a private channel.

**The permissions it needs (tasks v0.45, revision v0.31 R6).** Give exactly these repository permissions. Give no account permission and no organization permission.

| Permission | Access | What the runner does with it |
|---|---|---|
| Contents | Read and write | fetches the base branch, reads `sdd/sdd.toml`, pushes its branch and its signed merge commits, and merges the pull request |
| Pull requests | Read and write | opens and reads the pull request and its reviews, posts the review comment, and turns auto-merge on and off |
| Metadata | Read | lists the repositories and reads the rules of the base branch (the required checks) |
| Checks | Read | reads the check runs of the head commit (the records check and the required checks) |
| Actions | Read | finds the runs named `review evidence` of the head commit, to see whether the base moved |
| Commit statuses | Read | reads the commit statuses of the head commit (a required check that failed, revision v0.32) |

A read-only permission is not a write right (REQ-RUN-02).

**The permissions it must not hold.**

- No Workflows permission, except on CyberSkill's own runner. A workflow file that the runner pushes runs with the repository's secrets, so a misled coding agent could reach those secrets through it. REQ-RUN-02 allows Workflows write only on CyberSkill's own runner. The token of CyberSkill's own runner may hold Workflows write, also on this repository (cyberos) before the read-back of T-MERGE01-18. DEC-440 does not apply to that token (REQ-MERGE-04, DEC-535).
- Without the Workflows permission, the code host refuses a push of a change that the coding agent makes under `.github/workflows/`. The runner tries the delivery five times. Then it ends the work item with `deliver_failed`. A person carries such a change. A base update is the runner's merge commit of a moved base branch. When the code host refuses its push, the runner also tries five times. Then it ends the work item with `base_update_failed` (section 8).
- No Administration permission, and no right to change rulesets or branch protection (REQ-RUN-02).
- No Actions write (revision v0.31 R5). The runner reruns no check. When the base branch moved, it merges the base tip into its branch by a signed merge commit and pushes. That push starts new runs of the required checks (REQ-MERGE-03).
- No database credential that can push, staging included. A database push that the work needs is an approval request that a person carries out (REQ-RUN-02).

**No repository whose `[roles] god` lists the runner's login (REQ-RUN-02, REQ-MERGE-05).** In such a repository, `review-evidence` reads the login's review comment in place of Stephen's approval, and a signed commit of the login counts as the GOD holder's own. So the token has no access to a repository whose `sdd/sdd.toml` lists the runner's code-host login under `[roles] god`. The runner checks this too:

- At start it reads `sdd/sdd.toml` on the default branch of each repository that its token can list, and of each repository of its config. A missing file or list is an empty list. When a list names its login (compared casefolded), or a file cannot be read or parsed, the runner does not start (`runner_login_holds_god`).
- Before it works on a work item, at each new base tip and before each merge, it reads `[roles] god` of the base tip. When the list names its login, or the file cannot be read or parsed, it stops the work item with `runner_login_holds_god` and writes nothing more for it.

While the agent account holds GOD in this repository, no runner runs here under its login (REQ-MERGE-05). Before S grants GOD to the agent account in a repository, S removes that repository from the runner's token. The runner reads `[roles] god` only at the base tip, so it does not see a grant that is not yet in that list (plan section 29, residual risks).

## 3. The runner's signing key

The runner signs each commit that it pushes with its own SSH key (REQ-RUN-02, REQ-MERGE-02; revision v0.31 R4, DEC-525). Only the runner host keeps the key. The agent account's other signing key, for the sessions that Stephen directs, is never on the runner host (plan section 29).

**The operator makes the key on the host.** First make the runner's OS user and its folders (section 4, the first commands of your host kind). Then run this as the runner's OS user. The key has no passphrase, because the runner signs with no SSH agent and no terminal. Its file mode protects it.

```bash
mkdir -p /srv/cyberos-runner/key && chmod 700 /srv/cyberos-runner/key
ssh-keygen -t ed25519 -N "" -C "cyberos runner signing key" -f /srv/cyberos-runner/key/signing
chmod 600 /srv/cyberos-runner/key/signing
```

Give the path of the private key file, `/srv/cyberos-runner/key/signing`, as `signing.key` in the config (section 5). Send only the public key, `/srv/cyberos-runner/key/signing.pub`, to S. The private key never leaves the host. The start probe checks that the coding agent cannot read the key file (section 4).

**S registers the key to the agent account.** S, signed in to GitHub as the agent account, opens Settings > SSH and GPG keys > New SSH key, chooses the key type "Signing Key" and pastes the public key. Then a commit that the runner signs shows as verified for the agent account in each repository. In the config, `signing.name` is the agent account's code-host login (the runner refuses to start with `bad_config` when it is not), and `signing.email` is an email address of the agent account that GitHub verified.

**S removes the key with the tokens when the host is taken over.** See section 9.

## 4. The host: the runner apart from the coding agent

The runner runs the coding agent and the review session as a separate OS user, or in a container (REQ-RUN-06, REQ-RUN-08; DEC-522). The agent cannot read the runner's files, its process environment or its memory, and cannot write the runner's files or its git directory. The agent gets the work item's instructions and the AI key, and nothing else of the runner: not the agent account's credential, not the code-host token and not the signing key.

**What the host needs.** Node.js 22 or later, git 2.38 or later (the runner uses `git merge-tree --write-tree`), Python 3.11 or later (the runner reads `sdd/sdd.toml` with `tomllib`), `ssh-keygen` and `tar`. The CLI package is the folder `cli` of the release archive, and its command is `cyberos`. Take the folder from the release that your installation runs. The archive does not hold this guide.

**Four config keys run the isolation (`node` is optional).** Each of the first three is a command as a list of strings, with no shell:

- `isolation.wrapper` starts the coding agent in its place. The runner runs `isolation.wrapper` + `agent` in the worktree.
- `isolation.reviewWrapper` starts the review session in its place. The runner runs `isolation.reviewWrapper` + `review` in a new folder with the files of the head commit. The runner writes these files from the tree and the blobs of the commit, so no `.gitattributes` file of the commit hides a file or changes a byte. It does not write a symbolic link, a submodule or an unsafe path (for example a path with a `.git` part): nothing in the folder leads out of the folder. The review session gets the list of these entries (`files_not_in_folder`). The runner writes the whole diff to a file beside the folder, with the folder's path and `.diff` at the end. The review user can read this file and cannot change it. The runner deletes the folder and the file when the review ends. When the runner starts, it also deletes each `review-*` entry that an earlier process left in the review folder. Four limits apply: 200,000 entries in the tree of the head commit, 4 GiB of files, 10,000 names in each list, and 1 GiB for the file with the whole diff. When a head commit passes a limit, no session starts and the item ends with `review_failed`. The limits are constants of the runner (`REVIEW_LIMITS`), and no key of the config changes them. The review session must not share an OS user with the coding agent. The runner gives the review session no `HOME`, so the review wrapper makes a new empty home folder as the review user. It never uses the runner's home folder.
- `isolation.killAll` ends each process of the coding agent and of the review session. The runner runs it after each program, before it reads or deletes a folder. It must exit with code 0 only when no process remains. Another exit code stops the work (`agent_not_ended`), and the runner keeps the folders.
- `isolation.node` (optional) is the path of the Node.js program in the agent's place. Without it, the runner uses `node`.

**What the start probe checks.** Before it claims a work item, the runner checks the isolation (REQ-RUN-08). For each of the two wrappers:

1. A probe runs through the wrapper. It tries to read a file that only the runner can read, and the signing key file. It tries to read the runner's process environment and memory: it sends signal 0 to the runner's process, and on Linux it also opens `/proc/<pid>/environ` and `/proc/<pid>/mem`. It tries to write a file of the runner and to make a new file in the runner's `store`.
2. A sleeper process leaves its process group through the wrapper. Then the runner runs `isolation.killAll` and checks through the wrapper that the sleeper is gone.

Then a program through `isolation.wrapper` writes a marker in its home folder and its temporary folder. A program through `isolation.reviewWrapper` must read neither marker and must find its own home folder empty.

The probe does not test that the agent can write its worktree. When the default access rights of the `worktrees` folder are missing, the work item ends with `agent_failed` or `no_change`.

When one check fails or cannot run, the runner refuses to start with `runner_not_isolated` and claims no work item. Its message names the wrapper and the check. Before each review session, the runner also checks that the review session's home folder is empty. If it is not, it starts no session, and the step is `review_failed`.

**The runner's environment.** The runner reads `CYBEROS_AGENT_CREDENTIAL` and `CYBEROS_CODE_HOST_TOKEN` and removes them from its environment. No program that it starts gets them. It also removes `GH_TOKEN`, `GITHUB_TOKEN`, `SSH_AUTH_SOCK` and each variable whose name contains, for example, `TOKEN`, `SECRET`, `PASSWORD`, `CREDENTIAL`, `PRIVATE_KEY`, `API_KEY` or `ACCESS_KEY`. So the AI key does not reach the agent through the runner's environment. The wrapper gives the agent its AI key, from a file that only the agent's user can read.

### On a cloud machine (Linux, a separate OS user)

Make three OS users: `cyberos-runner` runs the runner, `cyberos-agent` runs the coding agent, and `cyberos-review` runs the review session. These names are examples. Use the same names in each file below.

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin cyberos-runner
sudo useradd --system --create-home --shell /usr/sbin/nologin cyberos-agent
sudo useradd --system --create-home --shell /usr/sbin/nologin cyberos-review
sudo mkdir -p /srv/cyberos-runner/store /srv/cyberos-runner/worktrees
sudo chown -R cyberos-runner: /srv/cyberos-runner
sudo chmod 700 /srv/cyberos-runner/store
sudo chmod 711 /srv/cyberos-runner
sudo setfacl -d -m u:cyberos-agent:rwx,u:cyberos-runner:rwx /srv/cyberos-runner/worktrees
```

The runner makes each worktree under `worktrees`. The default access rights (`setfacl -d`) pass to each new worktree. They let the coding agent write in its worktree, and let the runner read and delete what the agent writes. The agent has no write right on the worktrees folder itself. The agent cannot enter `store`. The runner makes the review folder `/srv/cyberos-runner/store-review` itself, with mode 0711 (the config's `store` with `-review` at the end).

**Warning.** Do not give the agent a write right on the `worktrees` folder. With that right, the agent can put a symbolic link in place of its worktree, and the runner would then commit and push the files that the link names, its key folder included. The runner checks that the worktree is the folder that it made before it reads it. When the check fails, it commits and pushes nothing and ends the work item with `worktree_replaced` (section 8). Keep the right off all the same: it would also let the agent change the worktree of another work item.

Put each AI key in a file that only its user can read, outside the home folder that the program gets. Make the folder first: `sudo install -d -o root -m 0755 /etc/cyberos-runner`. Each key file has mode 0400: for example `/etc/cyberos-runner/agent.key` with owner `cyberos-agent`, and `/etc/cyberos-runner/review.key` with owner `cyberos-review`. Each wrapper gives its program a new empty home folder for each run, so no run sees what an earlier run left. Then add the two wrapper scripts and the kill script, each owned by root with mode 0755:

```sh
#!/bin/sh
# /usr/local/libexec/cyberos-agent-env: runs as cyberos-agent. It makes a new empty home folder, gives the AI key, then runs the program.
MODEL_API_KEY=$(cat /etc/cyberos-runner/agent.key) || exit 1
HOME=$(mktemp -d) || exit 1
export MODEL_API_KEY HOME
exec "$@"
```

```sh
#!/bin/sh
# /usr/local/libexec/cyberos-review-env: runs as cyberos-review. It makes a new empty home folder, gives the AI key, then runs the program.
MODEL_API_KEY=$(cat /etc/cyberos-runner/review.key) || exit 1
HOME=$(mktemp -d) || exit 1
export MODEL_API_KEY HOME
exec "$@"
```

```sh
#!/bin/sh
# /usr/local/sbin/cyberos-runner-killall: ends each process of the two users. Exit code 0 only when no process remains.
pkill -KILL -u cyberos-agent
pkill -KILL -u cyberos-review
for i in 1 2 3 4 5; do
  if ! pgrep -u cyberos-agent,cyberos-review >/dev/null; then
    find /tmp -maxdepth 1 \( -user cyberos-agent -o -user cyberos-review \) -name 'tmp.*' -exec rm -rf {} +
    exit 0
  fi
  sleep 1
done
exit 1
```

`MODEL_API_KEY` is an example name. Use the name that your coding agent and your review program read. Then let `cyberos-runner` run these three commands with no password, in a file under `/etc/sudoers.d/` (edit it with `visudo -f`):

```text
cyberos-runner ALL=(cyberos-agent) NOPASSWD: /usr/local/libexec/cyberos-agent-env
cyberos-runner ALL=(cyberos-review) NOPASSWD: /usr/local/libexec/cyberos-review-env
cyberos-runner ALL=(root) NOPASSWD: /usr/local/sbin/cyberos-runner-killall
```

Do not let the two users start programs by a timer. Add `cyberos-agent` and `cyberos-review` to `/etc/cron.deny` and `/etc/at.deny`, or keep `/etc/cron.allow` and `/etc/at.allow` with only the users that may use them. The reason: cron or at can start a process of the agent's user after `isolation.killAll` reported that no process remains, and that process can then change the worktree while the runner reads it.

```bash
printf 'cyberos-agent\ncyberos-review\n' | sudo tee -a /etc/cron.deny /etc/at.deny >/dev/null
```

The `isolation` part of the config is then:

```json
"isolation": {
  "wrapper": ["sudo", "-n", "-u", "cyberos-agent", "/usr/local/libexec/cyberos-agent-env"],
  "reviewWrapper": ["sudo", "-n", "-u", "cyberos-review", "/usr/local/libexec/cyberos-review-env"],
  "killAll": ["sudo", "-n", "/usr/local/sbin/cyberos-runner-killall"],
  "node": "/usr/bin/node"
}
```

Give `node` as an absolute path, because `sudo` resets the search path. Run the runner as `cyberos-runner`, never as root. The runner needs no root right, so give it none (least privilege). The sudo rules above give it only the three commands.

### On an office machine

Use the setup of a cloud machine. A Linux machine takes the commands above as they are. On another system, use its own commands for the users, the sudo rules and the inherited access rights of the `worktrees` folder. Then let the start probe confirm the result: the runner does not start until each check passes. Keep the machine for the runner only, and do not sign in to it with the agent account or with a person's code-host account.

### In a container

A container runtime can take the place of the two OS users. Mount only the folder that the program needs: the worktree for the coding agent (read and write), the review folder and its `.diff` file for the review session (read only). Never mount the runner's `store`, its key folder, its home folder or the runtime's socket. The wrapper is a script that mounts its current folder. The runner starts the coding agent in the worktree, the review session in the review folder and the probe in `worktrees`. It starts the other start checks (the kill check and the separation check) and the home check before each review with no folder of their own, so they run in the runner's own current folder. So start the runner in the `worktrees` folder, for example with `WorkingDirectory=/srv/cyberos-runner/worktrees` in its service file. Else `-v "$PWD:$PWD"` mounts the runner's own folder into the container. For example, with Docker:

```sh
#!/bin/sh
# /usr/local/libexec/cyberos-agent-container: runs the program in a new container, with only the current folder mounted.
exec docker run --rm -i --init --label cyberos-runner-agent --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges \
  --env-file /srv/cyberos-runner/agent.env -v "$PWD:$PWD" -w "$PWD" cyberos-agent-image "$@"
```

The image holds Node.js and the coding agent. `agent.env` holds the agent's AI key, with owner `cyberos-runner` and mode 0600. Give user 10001 the default access rights of the `worktrees` folder (`setfacl -d`), as for `cyberos-agent` above, so that it can write its worktree. Do not give it a write right on the `worktrees` folder itself. The agent also needs a home folder that it can write, for example `--tmpfs /home/agent:uid=10001,gid=10001 -e HOME=/home/agent`. The review wrapper is the same with another label, another user, a read-only mount of the folder and of the file with the whole diff (`-v "$PWD:$PWD:ro" -v "$PWD.diff:$PWD.diff:ro"`), its own key file and a new empty home folder, for example `--tmpfs /home/review:uid=10002,gid=10002 -e HOME=/home/review`. The start checks and the home check run the review wrapper in a folder that has no `.diff` file. Mount the file only when it is there, because Docker makes a folder for a path that is not there. The start probe confirms the result. The kill command ends each container with one of the two labels, for example with `docker ps -q --filter label=...` and `docker kill`, and exits with code 0 only when no such container remains. Set `isolation.node` to the path of Node.js in the image. For example, the review wrapper:

```sh
#!/bin/sh
# /usr/local/libexec/cyberos-review-container: runs the review program in a new container, with the review folder and the whole diff, read only.
set -- cyberos-review-image "$@"
[ ! -f "$PWD.diff" ] || set -- -v "$PWD.diff:$PWD.diff:ro" "$@"
exec docker run --rm -i --init --label cyberos-runner-review --user 10002:10002 --cap-drop ALL --security-opt no-new-privileges \
  --env-file /srv/cyberos-runner/review.env --tmpfs /home/review:uid=10002,gid=10002 -e HOME=/home/review -v "$PWD:$PWD:ro" -w "$PWD" "$@"
```

### On the code host's CI

On the code host's CI, the coding agent runs in a container of the job (REQ-RUN-06). Use the container setup above inside the job. A hosted CI machine does not give the isolation by itself. The start probe decides: the runner starts only when each check passes (revision v0.31 R1). Keep these points:

- Run the runner's job in a repository that the runner's token cannot reach. A workflow of a repository that the runner works on runs code that the coding agent wrote, so it must never hold the runner's secrets.
- Keep `CYBEROS_AGENT_CREDENTIAL`, `CYBEROS_CODE_HOST_TOKEN`, the signing key and the AI keys as secrets of an environment that only the runner's job uses. The job writes the key to a file with mode 0600 and gives its path as `signing.key`. The secret store of that environment is part of the runner host.
- Give the job's own `GITHUB_TOKEN` no permissions (`permissions: {}`). The runner also removes `GITHUB_TOKEN` and `GH_TOKEN` from each program that it starts.
- The runner holds a work item only while its process lives. A new process reports each work item that an earlier process held as done with the step `restarted`, and a person makes a new work item for the rest. Before that report, it withdraws its own pending `dangerous_merge` request of the item's pull request. While the stop switch is set, the new process keeps such an item. It turns auto-merge off on the item's open pull request and reads it back. It reports `restarted` after S clears the switch. When a person stops such an item, the new process turns auto-merge off and reads it back, also at a cap. Then it lets the item go. At its first tick, the new process also looks at the newest work item of each branch of its agent account. It turns auto-merge off and reads it back only when a person stopped that item and the code host shows that the runner's login turned auto-merge on. It leaves auto-merge that a person turned on. So run the runner as one long job, not one short job for each tick: `--once` ends the process after one tick, and the next run then ends the work item with `restarted`. When no runner process sends a heartbeat for 15 minutes, the lease ends, and the work item is queued again.

## 5. The config file

The config is one JSON file. The runner reads it with `cyberos runner --config <file>` and refuses it with `bad_config` when a key is wrong. It holds no credential.

```json
{
  "installation": "https://sdd.example.org",
  "store": "/srv/cyberos-runner/store",
  "worktrees": "/srv/cyberos-runner/worktrees",
  "repositories": ["example-org/example-repo"],
  "agent": ["/usr/local/bin/coding-agent", "--headless"],
  "review": ["/usr/local/bin/review-session"],
  "isolation": {
    "wrapper": ["sudo", "-n", "-u", "cyberos-agent", "/usr/local/libexec/cyberos-agent-env"],
    "reviewWrapper": ["sudo", "-n", "-u", "cyberos-review", "/usr/local/libexec/cyberos-review-env"],
    "killAll": ["sudo", "-n", "/usr/local/sbin/cyberos-runner-killall"],
    "node": "/usr/bin/node"
  },
  "signing": {
    "key": "/srv/cyberos-runner/key/signing",
    "name": "example-agent-login",
    "email": "agent@example.org"
  }
}
```

- `installation`: the address of the CyberOS installation.
- `store`: an absolute path. The runner keeps one bare repository for each repository there. Each git call with the token runs there, and the runner makes each commit there.
- `worktrees`: an absolute path, for the worktree of each work item. The files of a worktree have the bytes of the commit. The runner writes `.git/info/attributes` there, so no `.gitattributes` file of the repository converts line ends, `$Id$` or an encoding, or runs a filter. `store`, `worktrees` and the review folder (`store` with `-review` at the end) must not be in each other.
- `repositories`: each repository as `owner/name`. The runner works only on a work item whose repository is in this list (else the step `no_repository`).
- `agent` and `review`: the programs of the coding agent and of the review session. The header of `app/cli/runner.mjs` gives their protocol. The protocol is JSON lines on standard input and standard output. The program writes a `model_call` line before and after each model call. The first line for the review session holds the diff, cut at 200,000 characters (`diff`). No key of the config changes this number. `diff_file` is the path of a file with the whole diff, and the runner cuts nothing in it. `files_not_in_diff` names each changed file that `diff` does not show in full. `files_not_in_folder` names each entry of the head commit that is not in the folder as a file. Make your review program tell the AI both lists. When `files_not_in_diff` is not empty, the program must read `diff_file` before it reports its findings. Only that file shows the removed lines and the deleted files. The result must then also give `diff_sha256` in `review`: the SHA-256, in lower-case hexadecimal digits, of the bytes of `diff_file`. Calculate it in the program, inside the wrapper, from the bytes of the file as the program reads them, before it changes them to text. The runner calculates its own value and does not send it. When `diff_sha256` is missing or different, the step is `review_failed` and the runner does not merge. When the program cannot read `diff_file`, it must exit with a code other than 0. If your review wrapper starts a container, make `diff_file` readable at the same path in the container.
- `isolation`: section 4.
- `signing`: section 3.
- `codeHost` (optional): `{"api": "...", "web": "..."}` for GitHub Enterprise Server, for example `https://github.example.org/api/v3` and `https://github.example.org`. Without it, the runner uses github.com.

## 6. Start the runner

Run the runner as its own OS user, in the `worktrees` folder (section 4), with the credential and the token in its environment:

```bash
CYBEROS_AGENT_CREDENTIAL="$(cat /srv/cyberos-runner/key/agent-credential)" \
CYBEROS_CODE_HOST_TOKEN="$(cat /srv/cyberos-runner/key/code-host-token)" \
cyberos runner --config /srv/cyberos-runner/config.json
```

Keep the credential file and the token file with owner `cyberos-runner` and mode 0600, in the key folder. The runner never prints them. It runs one tick a minute until it gets SIGINT or SIGTERM. With `--once`, it runs one tick and exits. Each tick sends a heartbeat, and a timer also sends one each minute while the coding agent or a review session runs. Each tick raises the spending request at a cap when one is due, takes one step of each work item that it holds, and then claims a work item when it may write. A runner not heard from for 15 minutes shows as not heard from on the Runners screen (REQ-RUN-05), in each state: the screen also shows it beside "Paused" or "Stopped".

**A new version.** A runner that runs keeps the version that it started with. To change it, stop the runner, install the new version and start it again. Do this before you turn auto-merge on for a repository. The review program must also give `diff_sha256` (section 5), or each change whose diff has more than 200,000 characters ends with `review_failed`.

When the runner refuses to start, it exits with code 1 and writes one line. The line starts with "The CLI failed:" and names the code as `[runner:<code>]` or `[codehost:<code>]`:

| Code | Cause | What to do |
|---|---|---|
| `no_token` | `CYBEROS_CODE_HOST_TOKEN` is empty | Give the token (section 2). |
| `no_credential` | `CYBEROS_AGENT_CREDENTIAL` is not an agent account's credential | Ask S for the credential (section 1). |
| `bad_config` | a config key is wrong, the signing key file does not exist, `signing.name` is not the token's login, or the review folder is not the runner's with mode 0711 | Correct the config or the folder (sections 3 to 5). |
| `no_login` | the runner cannot read its code-host login | Check the token and the network. |
| `codehost:no_token` | the code-host token is shorter than 20 characters (runner_github.mjs:35) | Give the whole token (section 2). |
| `codehost:bad_api` | `codeHost.api` is not an https address, or it has a query | Correct `codeHost` in the config (section 5). |
| `runner_not_isolated` | a check of the start probe failed or could not run | Correct the wrapper, the users or the kill command that the message names (section 4). |
| `runner_login_holds_god` | `[roles] god` of a repository that the token reaches names the runner's login, or a `sdd/sdd.toml` cannot be read or parsed | Remove that repository from the token, or correct the file (section 2). |

## 7. Spending and the caps

The runner's spending counts against its daily cap and its monthly cap, and against the organization's shared AI budget (REQ-RUN-03, REQ-RUN-04). The coding agent and the review session tell the runner before and after each model call. The runner reports each amount to CyberOS. A report of more than the daily cap, or a report while a cap is not set, after a cap is reached or while the stop switch is set, does not count. CyberOS refuses it with `runner_spend_refused` and shows it to S on the Runners screen.

**The review session costs AI too (tasks v0.45, revision v0.31 R2, DEC-523).** For each head commit of its pull request, the runner starts a fresh review session (REQ-MERGE-03). A new head comes from each push: the first delivery, a later work item of the same task, and each signed merge commit of a moved base branch. So one work item can cost one coding session and several review sessions. The spending of each review session counts against the same caps. Set the daily cap with room for these sessions. S also sets the caps to keep room for the organization's other AI use (REQ-RUN-04).

**What happens at a cap.** When a cap or the shared budget is reached, CyberOS refuses the runner's claims and writes. It still takes the spending reports and the runner's spending request (REQ-RUN-07). The runner stops a coding agent or a review session before its next model call. A stopped coding agent ends the work item with the step `agent_stopped`, and the runner pushes none of its work. A stopped review session runs again from the start after S grants more. The Runners screen shows the runner as paused. While the runner is paused at a cap, the shared budget or the stop switch, CyberOS still takes its heartbeat, and the heartbeat renews the leases of its work items (revision v0.33, DEC-531). So the runner keeps its work items, and it goes on with them after S grants more or clears the switch. It claims no new work item while it is paused. A work item is queued again only when no heartbeat comes for 15 minutes (the runner process ended, or it cannot reach CyberOS), or when the agent account is no longer a member of the item's project and the lease ends. At a cap or the shared budget, the runner writes nothing on the code host.

**The spending request at a cap (REQ-RUN-03, DEC-524).** At a cap, the runner raises one spending request for exactly its daily cap, for the period of the cap that it reached: the current UTC day at the daily cap, the current UTC month at the monthly cap. CyberOS decides which cap is reached (`caps_reached` of the runner view), and the runner computes nothing. S grants or declines it in the approval inbox. A grant adds that amount for that day or month. The runner writes one of these codes in its log, not on a work item:

| Code | Meaning |
|---|---|
| `spending_request_raised` | The runner raised the request for the period. |
| `spending_request_pending` | A request for the period is pending, so the runner raises no other. |
| `spending_request_declined` | S declined the request for the period, so the runner raises no other for it. The runner waits for the next period. |
| `budget_reached_no_request` | The shared budget is reached, so the runner raises no request. S raises the budget, or the runner waits for the next month. |

While the stop switch is set, the runner raises no spending request.

## 8. The codes of a work item, and what a person does

The runner writes its step as the first part of the work item's progress, for example `[runner:base_conflict] ...`. The Runners screen shows the progress in the panel "Work items". `app/cli/runner_merge.mjs` declares every code (`MERGE_STEPS`). The screen shows the code in plain words beside the state, for example "Done: the review found findings". Each code below ends the work item: the state is `stopped` where the table says so, else `done`. A person makes a new work item to go on.

| Code | State | What a person does |
|---|---|---|
| `required_check_failed` | stopped | A required check of the head commit failed. For a pull request that is not dangerous, auto-merge was on, and the runner turned it off and read it back (revision v0.32, DEC-529). For a dangerous pull request, before and after the grant and the approval, the runner first withdrew its own pending `dangerous_merge` request of the pull request, if it had one. A request that S already granted stays granted. A failed `review-evidence` run counts only when it started after the approval covered the head commit (revision v0.34, DEC-537, DEC-538). A failed commit status counts at once. Read the check that the progress names, then make a new work item to fix and retry. |
| `base_conflict` | stopped | The moved base tip does not merge into the runner's branch without a conflict. The runner pushed nothing. A person resolves the conflict, or merges by hand. |
| `runner_login_holds_god` | stopped | `[roles] god` of the base branch names the runner's login, or `sdd/sdd.toml` cannot be read. Remove the repository from the runner's token (section 2), or correct the file. |
| `evidence_other_project` | stopped | The coding agent named a package of another project, or the runner could not read it. Check the work item's instructions. |
| `review_findings` | done | The review session found findings, so the runner did not merge. Make a new work item of the same task: it continues the branch. |
| `review_failed` | done | The progress says which of these cases applies. (1) The review session gave no result, or the diff was cut and the result had no correct `diff_sha256`. (2) Its home folder was not empty. (3) The runner could not make a complete review folder, file with the diff or list of the changed files. The progress names the limit or the file. (4) A step before the session failed 5 times: a git command, or work on the review folder. The progress gives the last failure. (5) `isolation.killAll` failed (`agent_not_ended`). Check the review program, the review user's home folder and the kill command. For cases 3 and 4, check the runner's `store` and the free space on its disk. Then merge by hand or make a new work item. |
| `agent_stopped` | done | The runner stopped the coding agent at a cap, the shared budget or the stop switch. S grants more or clears the switch. When a person stopped the item, the runner writes no code: its log gets `item_not_held`, and the item keeps the person's state. When the runner cannot read the item, its log gets `item_unreadable`. The coding agent goes on, and the runner writes nothing until a read succeeds. While the runner is paused, CyberOS refuses this report, so the runner keeps the item and writes the code after the pause. When the runner process ends first, the item is queued again 15 minutes after the last heartbeat. Look at its state before you make a new work item. |
| `agent_failed`, `failed`, `deliver_failed` | done | The coding agent or the delivery failed. Read the progress and the runner's log. A failed `isolation.killAll` shows here as `agent_not_ended`: check the kill command. A change under `.github/workflows/` also ends at `deliver_failed` when the token has no Workflows permission (section 2). |
| `no_change` | done | The coding agent changed no file. Check the instructions. |
| `no_repository` | done | Add the repository to `repositories` in the config and to the token, or correct the work item. |
| `open_only` | done | A condition of the merge rule is false. The progress names it: `login_not_agent_account`, `ruleset_without_checks` or `no_kit_function`. A person reviews and merges the pull request. |
| `restarted`, `not_started` | done | The runner process ended while it held the item, or it was stopped first. When no runner process starts again within 15 minutes of the last heartbeat, the item is queued again instead. Look at its state before you make a new work item. |
| `agent_request_granted` | done | The coding agent asked for a request (for example a database push), and S granted it (revision v0.33, DEC-532). A person carries out what the request asks for. |
| `agent_request_declined` | stopped | S declined the request that the coding agent asked for. Read the reason of the decline. |
| `agent_request_closed` | stopped | The request that the coding agent asked for closed with no decision: it was withdrawn, or it is stale for a reason other than `agent:request_not_approvable_now`. Raise it again by a new work item if it is still necessary. |
| `agent_request_unknown` | stopped | The runner cannot find the request that the coding agent asked for, so the work item cannot wait on it. Look in the approval inbox for the request, then make a new work item if it is still necessary. |
| `merged`, `closed`, `pr_closed`, `base_changed` | done | Nothing to fix. For `base_changed`, the pull request now has another base branch. |
| `worktree_replaced` | done | The worktree folder is not the folder that the runner made: for example, the coding agent put a link to another folder in its place. The runner committed and pushed nothing, and it did not delete that path. Check the isolation of the coding agent (section 4), then make a new work item. |
| `base_update_failed` | done | The base moved, and the push of the runner's merge commit failed 5 times (`DELIVER_TRIES`) for a reason that can go away, for example the network. Read the progress, check the token and the network, then merge by hand or make a new work item. |

**A person stops a work item.** Before each write and after each spending report, the runner reads the work item again (DEC-248 clause 3). When the runner no longer holds the item (a person stopped it, its lease ended or it is done), the runner ends the coding agent or the review session before its next model call. It writes nothing more for its work items after the read that shows the stop, except the auto-merge stop below. A write that it already started can still complete. Then it lets the item go. Its log gets the line `[runner:item_not_held]` with the state that it read. The item keeps the person's state and the last progress of the runner. When the item's pull request is open with auto-merge on, the runner first turns auto-merge off and reads it back (revision v0.33, DEC-533). It makes no other write on the code host, and its log gets `auto_merge_off_at_stop`. When the read-back still shows auto-merge on, its log gets `auto_merge_still_on`, and the runner tries again at its next tick. The pull request stays open. When the API refuses a report with `agent:lease_lost`, the answer also names the item's state (`work_item_state`) and whether the agent account is still a current member of the project (`current_member`).

These codes do not end the work item. The runner goes on at its next tick: `working`, `auto_merge_on`, `waiting_review`, `waiting_checks`, `records_failed`, `base_updated`, `head_moved` and `not_pushed`. The codes `may_not_write`, `item_not_held`, `item_unreadable`, `auto_merge_off_at_stop`, `auto_merge_still_on`, `pull_request_ended_at_stop`, `request_unreadable` and `step_failed` go to the runner's log only, never to a work item. `auto_merge_still_on` also shows that the code host failed at a stop. `step_failed` shows that a step failed, and the runner tries it again at its next tick. The codes `waiting_grant`, `waiting_approval` and `waiting_on_request` wait on a person. For a dangerous pull request, S grants the `dangerous_merge` request of the head commit, and an account in `[review] approvers` approves the head commit on the code host (REQ-RUN-01). The runner counts an approval only when it is the latest review of an account in `[review] approvers` of `sdd/sdd.toml` at the base tip, on the head commit, and that account is not the author of the pull request. In CyberSkill's repository that account is Stephen's. When the list is missing or empty, no approval counts, and the work item waits at `waiting_approval` with no end. A grant of the `dangerous_merge` request does not end the work item.

**A request that the coding agent asked for (revision v0.33, DEC-532).** When the coding agent asks for a request of another kind, for example a database push, the runner raises it, and the work item waits at `waiting_on_request`. At each tick the runner reads the request. While it is pending, the item waits. The item also waits while nobody can approve the GOD act of the request (`agent:request_not_approvable_now`), because that request can wait again. When S grants it or declines it, or it is withdrawn or is stale for another reason, the runner ends the item with `agent_request_granted`, `agent_request_declined` or `agent_request_closed` (the table above). Before that report, it turns auto-merge off on the item's pull request when it is on, and reads it back. Then it withdraws its own pending `dangerous_merge` request of the item's pull request. When the runner cannot read the request, its log gets `request_unreadable`, and the item keeps the wait. The pull request stays open with auto-merge off: a person merges or closes it, or makes a new work item that continues the branch. At a cap or the shared budget, the withdrawal and the report wait until the runner may write again.

**The stop switch and the caps.** While a cap or the shared budget is reached, the runner writes nothing for its work items. While the stop switch is set, it writes one thing only for its work items: when the pull request of a work item that it holds is open with auto-merge on, it turns auto-merge off and reads it back (`auto_merge_off_at_stop`, DEC-533). It keeps its work items. In both cases CyberOS still takes the heartbeat and the spending reports. At a cap or the shared budget it also takes the spending request. While the stop switch is set, the Runners screen shows an item at `auto_merge_on` as "auto-merge was on, and the runner turns it off while its stop switch is set". After S clears the switch, the merge rule turns auto-merge on again only on its own conditions. S or the approver of a project sets the stop switch on the Runners screen ("Set the stop switch"). Only S clears it.

## 9. When the host is taken over

A taken-over runner host acts with the agent account's rights until its tokens are revoked and its signing key is removed (plan section 29, residual risk R-62). Where the agent account holds GOD, a commit signed with the runner's key counts as the holder's own. So act at once. Do steps 1 to 4 at the same time, not one after another:

1. S or the approver of a project sets the runner's stop switch on the Runners screen. CyberOS then refuses the runner's claims and writes. CyberOS still takes the heartbeat and the spending reports, so the runner keeps its work items until step 2 ends the credential or a person stops each item.
2. S rotates the agent account's credential on the Organization screen, or retires the agent account. The old credential ends at once.
3. S revokes the runner's code-host token. On GitHub, signed in as the agent account: Settings > Developer settings > Personal access tokens > Fine-grained tokens, then revoke the token.
4. S removes the runner's signing key from the agent account: Settings > SSH and GPG keys, then delete the signing key.
5. Turn auto-merge off on each open pull request of the agent account. Read each commit that the host pushed before you merge anything of it.
6. Revoke each AI key that the host held, at its provider, and make new ones.

Then make a new host with a new signing key (section 3) and a new token (section 2). S registers the new key. Do not move the old key to the new host.
