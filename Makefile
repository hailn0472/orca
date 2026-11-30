SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := build

.PHONY: build deps update help

define use_toolchain
node_version=$$(python3 -c 'import json; print(json.load(open("package.json"))["engines"]["node"])'); \
if [[ "$$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)" != "$$node_version" ]]; then \
	nvm_script="$${NVM_DIR:-$$HOME/.nvm}/nvm.sh"; \
	if [[ ! -s "$$nvm_script" ]]; then \
		printf 'Install Node %s or load nvm before running make.\n' "$$node_version" >&2; \
		exit 1; \
	fi; \
	set +u; \
	source "$$nvm_script" --no-use; \
	nvm use "$$node_version" >/dev/null || nvm install "$$node_version"; \
	set -u; \
fi; \
pnpm_version=$$(node -p 'require("./package.json").packageManager.split("@")[1].split("+")[0]'); \
bun_version=$$(< config/.bun-version); \
if [[ "$$(pnpm --version 2>/dev/null || true)" != "$$pnpm_version" ]]; then \
	npm install --global --no-audit --no-fund "pnpm@$$pnpm_version"; \
fi; \
if [[ "$$(bun --version 2>/dev/null || true)" != "$$bun_version" ]]; then \
	npm install --global --no-audit --no-fund "bun@$$bun_version"; \
fi
endef

define install_dependencies
pnpm install --frozen-lockfile --prefer-offline; \
pnpm -C mobile install --frozen-lockfile --prefer-offline
endef

build:
	@test "$$(uname -s)" = Linux || { printf 'Linux host required.\n' >&2; exit 1; }
	@command -v rpmbuild >/dev/null || { printf 'Install rpm for RPM packaging (Ubuntu: sudo apt install rpm).\n' >&2; exit 1; }
	@$(use_toolchain); \
	$(install_dependencies); \
	export NODE_OPTIONS="$${NODE_OPTIONS:---max-old-space-size=4096}"; \
	pnpm run build:linux --publish never; \
	printf '\nLinux packages are in %s/dist\n' "$(CURDIR)"

deps:
	@$(use_toolchain); \
	$(install_dependencies)

update:
	@branch=$$(git symbolic-ref --quiet --short HEAD) && \
	remote=$$(git config --get "branch.$$branch.remote") && \
	ref=$$(git config --get "branch.$$branch.merge") || { \
		printf 'The current branch needs a configured upstream.\n' >&2; exit 1; \
	}; \
	git pull --ff-only --no-tags -- "$$remote" "$$ref"
	$(MAKE) build

help:
	@printf '%s\n' \
	  'make build   Build Linux AppImage, DEB, and RPM for this host in dist/' \
	  'make deps    Install the pinned toolchain and project dependencies' \
	  'make update  Pull the current branch upstream with fast-forward only, then build' \
	  'Linux packaging needs a working Docker daemon and rpmbuild.'
