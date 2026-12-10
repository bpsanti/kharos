# Contributing

Thanks for wanting to contribute.
One rule up front:

**Every pull request to `main` is raised through [no-mistakes](https://github.com/kunchenguid/no-mistakes).**

no-mistakes puts a local git proxy in front of your real remote.
Pushing through it runs a review, test, lint and documentation pipeline on your change in an isolated worktree, pushes the branch only after the checks pass, and opens the pull request for you with a record of what ran.
The pipeline is the same for everyone: [`.no-mistakes.yaml`](.no-mistakes.yaml) names its commands, and they are the ones [`ci.yml`](.github/workflows/ci.yml) runs.
CI also runs `npm run validate`, which the pipeline leaves out because it needs the `claude` CLI; run it yourself before you push a change to the plugin manifest or a skill.
A separate CI job runs `test/guard.test.ts` with git 2.43, where the guard once found nothing.

A GitHub Actions check, `PR must be raised via no-mistakes` (the workflow [`no-mistakes-required.yml`](.github/workflows/no-mistakes-required.yml)), checks this.
It requires the no-mistakes signature and a structured attestation in the pull request body, from no-mistakes v1.46.0 or newer.
The attestation must name the current head commit of the pull request and report the review, test and document steps as completed, so a pull request opened by hand, or one pushed again after its attestation was written, fails the check.
Only automation is exempt: `github-actions[bot]` and `dependabot[bot]`.
Pull requests from people, the maintainer included, go through the pipeline, and the maintainer does not review or merge a pull request that fails the check.

## Setup

You need Node.js 22.18 or newer and `git`.

```sh
npm ci
npm run check       # typecheck and tests, no network
npm run validate    # claude plugin validate . --strict
npm run build       # compile to dist/, which only the npm package ships
```

The tests run offline: they use a fake `claude` binary and a temporary `KHAROS_HOME`.
[docs/testing.md](docs/testing.md) covers them, the property tests and testing against real cloud sessions.

## Raising a pull request

1. Install no-mistakes (v1.46.0 or newer):

   ```sh
   curl -fsSL https://raw.githubusercontent.com/kunchenguid/no-mistakes/main/docs/install.sh | sh
   ```

   Other ways to install it are in its [installation guide](https://kunchenguid.github.io/no-mistakes/start-here/installation/).
2. Fork the repository and clone your fork, or clone this repository and add your fork as a second remote.
   Keep `origin` pointing at `git@github.com:bpsanti/kharos.git`, so the pull request opens against it.
3. Create a branch and make your change.
4. Initialize the gate with your fork as the push target:

   ```sh
   no-mistakes init --fork-url git@github.com:<you>/kharos.git
   ```

   Someone with push access to this repository can run plain `no-mistakes init`.
5. Commit your change.
6. Push through the gate, not to `origin`:

   ```sh
   git push no-mistakes
   ```

7. Run `no-mistakes` to attach to the pipeline, watch its findings, let it fix what it can, and answer the questions it asks.
   If you use Claude Code, `/no-mistakes` in your session does the same.
   Follow the live help of your installed version for the exact steps.
8. When the pipeline passes, it pushes the branch to your fork and opens the pull request against this repository.

Do not edit the part of the pull request body that no-mistakes writes (the signature line and the attestation comment), and do not push to the branch another way afterwards: a new head needs a new run of the pipeline.
If the check fails, its log says what is missing; usually `git push no-mistakes` again is the fix.

## Conventions

- Write the pull request title and every commit message in English, in the form the history already uses: `feat(setup): ask every question as one list`, `fix(permissions): ...`, `docs: ...`, `chore: ...` or `test: ...`.
  The pull request is squash merged, so its title becomes the message in the history.
- Add an entry under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) for every change a person using kharos can see.
- Add or update tests with each change, and run `npm run check` before you push.
  A fix comes with a test that fails without it.
- Keep the [README](README.md) a short overview and put detail in the matching file of [docs/](docs/); `test/docs.test.ts` checks that the commands, flags and links the documents cite exist.
- In Markdown, put each full sentence on its own line.
- Report a vulnerability privately, as [SECURITY.md](SECURITY.md) says, never in an issue or a pull request.

## Maintaining the required checks

Protection of `main` is a repository setting, not something a workflow file turns on.
The maintainer applies it as a ruleset on `main` and keeps it in place, with these rules:

- require a pull request to change `main`, with no required review;
- require the checks `check (22.18)`, `check (24)` and `PR must be raised via no-mistakes` to pass, each bound to the GitHub Actions app (integration id 15368), so another integration cannot report the same name;
- block force pushes and deletion.

The first two names are the matrix jobs of `ci.yml`, one per Node version; the last is the job name in `no-mistakes-required.yml`, not the workflow's title.
Rename one of these jobs only together with the ruleset, because a required check that no longer exists leaves every pull request waiting.
Confirm the exact names in a real pull request's checks before you change the ruleset.
