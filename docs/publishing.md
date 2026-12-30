# Publish a release

For the maintainer. Hosts read the text of the release page and [selected campaigns](selected-campaigns.md).

You act three times: you push the tag, approve the upload, and publish the draft. Everything between is done and checked on GitHub's machines by two workflows, `release.yml` and `publish.yml`. **Nothing is public before the last step,** with one exception: the signatures of step 3 go into a public log, with the names and checksums of the files.

## Once, before the first release

These are settings of the repository, which no workflow can make:

| Setting | Where on GitHub | Why |
|---|---|---|
| Environment `release` with you under **Required reviewers** | Settings, Environments, New environment | The job waits for you there. Without a reviewer it stops with an error |
| In the same environment, only tags `v*` | Deployment branches and tags | Nothing else can ask for approval |
| **Enable release immutability** | Settings, General, Releases | Published files and tags cannot be changed any more, not even by you |
| Protection for `main` | Settings, Rules, Rulesets | Only reviewed changes get in, and only commits of `main` are published |

## Make a release

1. **Prepare the commit** and merge it into `main`, then push the tag, as [CONTRIBUTING](../CONTRIBUTING.md#releases) says. The release check runs every test on that commit.
2. When all has passed, the publishing starts. It refuses a development version, a commit that is not on `main`, and a version that is published already. Then it waits. On the run's page press **Review deployments**, tick `release` and choose **Approve and deploy**. To stop here, choose **Reject**: nothing was uploaded.
3. The rest takes a while and needs nobody:
   - the image is built on a machine with a 64-bit PC processor (x86-64) and on one with 64-bit ARM, and each is started, played and backed up there;
   - both are uploaded to `ghcr.io/d14b0l1c/diabolic-vtt` under one name;
   - the [release files](release-downloads.md) are made around the image's digest and checked, with [what is in the image](image-contents.md);
   - files and image are signed: the signature says that this workflow made them from this commit;
   - a **draft** of the release is made, with the text of its page;
   - another machine downloads the draft, checks it, installs it, takes campaigns out and goes back.
4. **Look at the draft** under Releases: the text, the files, and the run without an error. Try it yourself if you like.
5. **Make the image public,** at the first release only: the package page of `diabolic-vtt`, Package settings, Change visibility. It starts private, and hosts could not download it. This cannot be taken back.
6. Press **Publish release** on the draft. From then on nothing in it can be changed.

A version such as `1.1.0-rc.1` goes the same way and is marked as a pre-release. Stop before step 5 and it is a rehearsal.

## If something goes wrong

- **Before you published:** delete the draft, mend the fault, and use a new version number: a pushed tag is never moved. If a machine only failed by chance, **Re-run failed jobs** goes on where it stopped; if there is a draft already, delete it first.
- **A published version is bad:** leave it up. Put a warning at the top of its text, mark the earlier good version as **latest**, and publish a corrected one. Deleting it would take the image away from hosts who run it, and an immutable version's number cannot be used again.

## What the parts are

| Part | Does |
|---|---|
| `.github/workflows/release.yml` | Every check on a tag. Hands over to the next only when all passed and the tag was pushed |
| `.github/workflows/publish.yml` | The steps above. The only workflow that may write; each job has only the rights it needs, and no job has a secret key |
| `tools/distribution/build-release.js` | [Release files](release-downloads.md) |
| `tools/distribution/release-notes.js` | The text of the page: `--dir <release files>` prints it |

The signature protects against files that were swapped or made elsewhere. It does not protect against someone who takes over the GitHub account: keep two-step sign-in on. The [installer](installer.md) checks checksums, not signatures, because it works without a network.
