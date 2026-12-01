#!/usr/bin/env python3
"""Verify selected live services and publish each complete local repository to gptenv."""

import argparse
import concurrent.futures
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.request

HOST = "https://gptenv-x402-catalog.defcronyke.workers.dev"
BASELINE = "https://release-data-qa.defcronyke.workers.dev/.well-known/x402"


def read(url, payload=None):
    headers = {"User-Agent": "ReleaseDataQA-Operations/1.0"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode()
    request = urllib.request.Request(url, data=data, headers=headers)
    try:
        response = urllib.request.urlopen(request, timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, json.load(response)


def run(args, directory=None, check=True):
    return subprocess.run(args, cwd=directory, text=True, capture_output=True, check=check)


def verify_live(slug, item, directory, recipient):
    example_file = directory / "example.json"
    example = json.loads(example_file.read_text())
    status, live = read(item["example_url"])
    assert status == 200 and live == example, f"{slug}: worked example mismatch"
    status, spec = read(item["openapi_url"])
    assert status == 200 and f"/{slug}/v1/check" in spec["paths"], f"{slug}: missing OpenAPI"
    status, quote = read(item["url"], live["request"])
    assert status == 402 and quote["x402Version"] == 2, f"{slug}: missing x402 V2 quote"
    offer = quote["accepts"][0]
    assert (offer["network"], offer["amount"], offer["payTo"].lower()) == ("eip155:8453", "40000", recipient)
    assert quote["resource"]["url"] == HOST + f"/{slug}/v1/check"
    return example_file.read_bytes()


def publish(slug, item, root, recipient):
    directory = root / slug
    expected = verify_live(slug, item, directory, recipient)
    name = "gptenv/" + slug
    if not (directory / ".git").exists():
        run(["git", "init", "-b", "main"], directory)
    lookup = run(["gh", "api", "repos/" + name], check=False)
    if lookup.returncode:
        if "HTTP 404" not in lookup.stderr:
            raise ValueError(lookup.stderr)
        run(["git", "add", "-A"], directory)
        run(["git", "-c", "commit.gpgsign=false", "commit", "-m", "Publish " + slug + " x402 service"], directory)
        run(["gh", "repo", "create", name, "--public", "--source", str(directory),
             "--remote", "origin", "--push", "--homepage", HOST + "/" + slug,
             "--description", item["description"]], directory)
        lookup = run(["gh", "api", "repos/" + name])

    repo = json.loads(lookup.stdout)
    assert repo["private"] is False and repo["homepage"] == HOST + "/" + slug
    remote = run(["gh", "api", "repos/" + name + "/contents/example.json", "-H", "Accept: application/vnd.github.raw+json"]).stdout.encode()
    assert remote == expected, f"{name}: published example differs from verified service"
    signed = run(["gh", "api", "repos/" + name + "/contents/service.mjs", "-H", "Accept: application/vnd.github.raw+json"]).stdout.encode()
    assert signed == (directory / "service.mjs").read_bytes(), f"{name}: published source differs"
    return repo["html_url"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slugs", nargs="+")
    parser.add_argument("--root", type=Path, default=Path("../../tmp/gptenv-x402-repos"))
    args = parser.parse_args()
    status, baseline = read(BASELINE)
    assert status == 200
    recipients = {offer["payTo"].lower() for entry in baseline["resources"] for offer in entry["accepts"]
                  if offer["network"] == "eip155:8453"}
    assert len(recipients) == 1
    recipient = next(iter(recipients))
    assert re.fullmatch(r"0x[a-f0-9]{40}", recipient)
    status, catalog = read(HOST + "/.well-known/x402")
    assert status == 200
    items = {entry["url"]: entry for entry in catalog["resources"]}
    failures = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {}
        for slug in dict.fromkeys(args.slugs):
            assert re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug)
            item = items[HOST + "/" + slug + "/v1/check"]
            futures[pool.submit(publish, slug, item, args.root.resolve(), recipient)] = slug
        for future in concurrent.futures.as_completed(futures):
            slug = futures[future]
            try:
                print(slug, future.result(), flush=True)
            except Exception as error:
                failures += 1
                detail = getattr(error, "stderr", None) or str(error)
                print(slug, detail, file=sys.stderr, flush=True)
    sys.exit(int(bool(failures)))


if __name__ == "__main__":
    main()
