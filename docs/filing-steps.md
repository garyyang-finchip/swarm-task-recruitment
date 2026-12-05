# Filing steps — ethereum/ERCs pull request and Magicians thread

Status: filed as ethereum/ERCs#2305 (2026-12-05), number ERC-8536 assigned the same day; the steps below are kept as the record of how the filing was done, with the placeholder `9999` used before the assignment.

The order that worked for the earlier proposals in this line (ERC-8447, ERC-8471, ERC-8506 and the others): repository first, Magicians thread second, pull request third, then the `discussions-to` fix-up inside the pull request.

## 1. Public repository

Upload this package to `github.com/garyyang-finchip/swarm-task-recruitment` (public, CC0-1.0) through the GitHub web interface, keeping the folder layout. Files that must not be uploaded: `deployments/sepolia/keys.json` (session private keys; already excluded by `.gitignore` and absent from the zip), `node_modules/`, `out/`, `cache/`, `ercs-pr-package/` (the filing package is rebuilt from `ERCS/` and `assets/`; it is included in the zip only as the ready-to-upload copy for step 3).

The web interface refuses a commit above roughly 25 MB; this package is far below that, so one commit per top-level folder is enough. Commit messages carry no attribution trailer.

## 2. Magicians thread

Post `docs/magicians-post.md` in the **ERCs** category with the title given at its top. Once the topic exists, copy its URL (`https://ethereum-magicians.org/t/<slug>/<id>`).

## 3. ethereum/ERCs pull request

1. On `github.com/ethereum/ERCs`, open `ERCS/`, choose **Add file → Create new file**, name it `ERCS/erc-9999.md`, paste the content of `ercs-pr-package/ERCS/erc-9999.md`, replace the `discussions-to` placeholder (`…/TBD`) with the Magicians URL from step 2, and choose **Propose changes** (not "Commit directly"). GitHub creates the fork and the branch; name the branch `add-erc-swarm-task-recruitment`.
2. On the same branch of the fork, upload the folder `ercs-pr-package/assets/erc-9999/` (contracts, schemas, vectors) with **Add file → Upload files**, one commit.
3. Open the pull request against `ethereum/ERCs:master` with the title `Add ERC: Swarm Task Recruitment`. The body lists what the proposal is in two or three sentences and links the Magicians topic and the reference repository. No attribution footer.
4. CI runs `eipw` and the `markdownlint` and `codespell` jobs. The package lints with 0 structural findings under the ERCs configuration; the only expected notes before the number is assigned are the placeholder number itself and the `discussions-to` placeholder if step 1 was skipped.
5. When an editor assigns the number, the editor's note is a review conversation on the ERC file: rename `ERCS/erc-9999.md` to `ERCS/erc-<N>.md` and `assets/erc-9999/` to `assets/erc-<N>/`, update `eip: 9999` in the preamble and the asset links in the text (the reference-implementation links use `../assets/eip-9999/…`), wait for CI to go green, then reply inside that conversation and click **Resolve conversation**. The local tooling regenerates the package for the assigned number: `python3 scripts/make-filing-package.py --number <N> --discussions <magicians-url>`.

## 4. After the number is assigned

- Retitle the Magicians topic `ERC-<N>: Swarm Task Recruitment` and add the pull request link to the first post.
- In the repository, rename `ERCS/erc-9999.md` and `assets/erc-9999/` the same way, update `README.md`, `foundry.toml` (`src`), the schema `$id` paths if the number appears in them, and re-run `forge test` and `node tools/vectors.js`.
- The Sepolia record needs no change: the deployed contracts are number-neutral.
