# ReviewBot as a CI step

Written 2026-12-08. This is a third way to run the same review, beside local mode (the product, and the default) and hosted mode (docs/HOSTED_MODEL_PLAN.md): the review runs inside a GitHub Actions job, so a pull request is reviewed without the laptop being on.

What has and has not been run, as of that date. The action's review and comment scripts were run on a laptop on the paths that need no model: a range with nothing eligible (exit 0, the summary written), Ollama down (exit 2, nothing written), no pull request in the event (exit 2), an `ollama-url` that is not loopback (refused by `STRICT_LOCAL`, exit 2), and a 70,000 character review cut for a comment. The action has not yet run on a GitHub runner, so the step that starts Ollama in the job is untested and there is no speed figure anywhere in this document. The first run's numbers go in the section "What it costs" with their date.

## What runs where

`action.yml` at the root of this repository is a composite action. It installs the backend from `backend/requirements.lock` with hashes, starts the Ollama image `Dockerfile.local` builds on (pinned by digest) with its port published on the runner's loopback only, pulls the model, and runs `backend/scripts/review_diff.py` on the pull request's range. That command is the App's pipeline: the same file selection and size gate, redaction, reviewer, post-filters and renderer. The review is written to the job summary, and optionally posted as one comment.

This is not local mode, and nothing the README says about local mode describes it. In plain words:

- The diff, the prompt and the model's output are processed on a GitHub-hosted runner, a virtual machine GitHub starts for the job. GitHub already holds the repository, so no party sees the diff that did not have it before. No inference provider is involved and none can be: `review_diff.py` pins `STRICT_LOCAL` on, so the model must be on loopback and a cloud model tag is refused, and the container runs with `OLLAMA_NO_CLOUD=1`.
- The job downloads three things before the review: Python wheels from PyPI, the Ollama image from Docker Hub, and the model from Ollama's registry. None of those requests carries the diff.
- The review itself goes to the job summary, which GitHub stores with the run, and to a pull request comment if you ask for one.

On a public repository the standard runner is 4 vCPU and 16 GB with no GPU, and its use is free ([GitHub's runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)). That holds `qwen3.5:9b` (6.6 GB) and not `qwen3-coder:30b` (19 GB). On a private repository the same label is 2 vCPU and 8 GB with metered minutes; that has not been tried and the 9B at a 16k context is not expected to fit.

## Use it in another repository

```yaml
name: Review

permissions:
  contents: read

on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]

concurrency:
  group: review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  review:
    if: ${{ !github.event.pull_request.draft && github.event.pull_request.user.type != 'Bot' }}
    runs-on: ubuntu-latest
    timeout-minutes: 120
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: ThomasJButler/ReviewBotProtocol@<a commit SHA of this repository>
```

Pin the action to a commit SHA, as you would any action that reads your code. `fetch-depth: 0` is needed: the review diffs the pull request's base against its head and both must be in the checkout. This repository reviews its own pull requests with the same file, `.github/workflows/review.yml`, with `uses: ./` in place of the last line.

| Input        | Default      | What it does                                                                                                                                          |
| ------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model`      | `qwen3.5:9b` | The reviewer's Ollama tag.                                                                                                                            |
| `max-files`  | `6`          | At most this many files, riskiest first. Low because the runner has no GPU; the App's default is 25.                                                  |
| `comment`    | `false`      | Also post the review as one pull request comment. The job then needs `pull-requests: write`. A fork's pull request never has it and gets the summary. |
| `ollama-url` | empty        | A loopback URL of an Ollama that already holds the model. Empty starts Ollama in the job. See "Moving the model".                                     |

The job fails only when the review could not run. A review in which one file's model call failed is a warning, and the file is listed under Not reviewed.

## What it costs

Money: nothing on a public repository.

Time: not measured yet. The model call has 30 minutes per file (`OLLAMA_TIMEOUT_SECONDS=1800`) and the job two hours, both chosen to be generous rather than from a measurement. To fill in from the first run: the seconds to pull the model, the wall time per file, and the prompt eval and eval rates Ollama reports.

The model is pulled on every run rather than cached. A cache entry on GitHub belongs to the pull request that wrote it and a repository has 10 GB of cache ([dependency caching reference](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)), so two open pull requests would hold 13 GB of models and evict the pip and npm caches the tests use. If the pull turns out to be the slow part, that is the thing to revisit.

## Moving the model

`ollama-url` is the one seam. Give it a loopback URL and the action starts nothing: it reviews against whatever answers there. Anything that is not loopback is refused, which is the same rule hosted mode follows, so a remote model has to be brought to loopback by a tunnel that an earlier step of your job opens.

- A GPU you rent. The options, priced on 2026-12-08, are in the addendum of docs/HOSTED_MODEL_PLAN.md. None of them is built or tested.
- Your own box. A tunnel from the job to the box, then `ollama-url`. The other route, a self-hosted runner on the box, is not one to take on a public repository: GitHub's guidance is that self-hosted runners "should almost never be used for public repositories", because a fork's pull request can run code on the machine ([secure use reference](https://docs.github.com/en/actions/reference/security/secure-use)). For your own box the App and its webhook, which is what this project is, already does the job.

## What keeps it safe

- The workflow triggers on `pull_request`, never `pull_request_target`. A pull request from a fork then runs with a read-only token and no secrets ([events reference](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)), and the action needs neither.
- No run script contains a `${{ }}` expression. The base and head SHAs, the model tag and the other inputs reach the scripts through `env`, so a branch name or an input cannot carry a command. `backend/tests/test_ci_action.py` holds that, along with the Ollama version matching `Dockerfile.local` and the trigger staying `pull_request`.
- The review is a model's output about a diff anyone can write. It goes through the same renderer and sanitiser as a review the App posts.
- In this repository the workflow uses `./`, so a pull request is reviewed by its own version of the action. That is the same trust as running its tests: read-only contents, no secrets. Another repository runs the version it pinned.
- Drafts and pull requests opened by bots are skipped, matching `REVIEW_DRAFTS=false` and `REVIEW_BOT_PULL_REQUESTS=false`.
