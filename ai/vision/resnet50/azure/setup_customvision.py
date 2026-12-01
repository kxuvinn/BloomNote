"""
Custom Vision 학습용 · 예측용 리소스(S0)를 만들고 키를 .env 에 저장한다. 한 번만 실행하면 된다.
Custom Vision은 Korea Central을 지원하지 않아 Japan East에 만든다 (리소스 그룹은 그대로).

    python azure/setup_customvision.py --subscription <구독 ID> --resource-group smu-team1

.env 는 .gitignore 에 들어 있다. 키는 절대 커밋하지 않는다.
"""
import argparse
import json
import time
import urllib.request
from pathlib import Path

from azure.identity import InteractiveBrowserCredential

ROOT = Path(__file__).resolve().parents[1]
API = "2023-05-01"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--subscription", required=True)
    ap.add_argument("--resource-group", required=True)
    ap.add_argument("--location", default="japaneast")
    ap.add_argument("--sku", default="S0")
    ap.add_argument("--prefix", default="bloomnote-cv")
    args = ap.parse_args()

    token = InteractiveBrowserCredential().get_token("https://management.azure.com/.default").token
    base = (f"https://management.azure.com/subscriptions/{args.subscription}/resourceGroups/{args.resource_group}"
            f"/providers/Microsoft.CognitiveServices/accounts")

    def call(method, url, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(f"{url}?api-version={API}", data=data, method=method,
                                     headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r) if r.length != 0 else {}

    out = {}
    for role, kind in [("train", "CustomVision.Training"), ("pred", "CustomVision.Prediction")]:
        name = f"{args.prefix}-{role}"
        print(f"[create] {name} ({kind}, {args.sku}, {args.location})")
        call("PUT", f"{base}/{name}", {
            "kind": kind, "sku": {"name": args.sku}, "location": args.location,
            "properties": {"customSubDomainName": name}, "tags": {"project": "bloomnote"},
        })
        for _ in range(60):
            acc = call("GET", f"{base}/{name}")
            state = acc["properties"].get("provisioningState")
            if state in ("Succeeded", "Failed"):
                break
            time.sleep(5)
        if state != "Succeeded":
            raise SystemExit(f"{name} 생성 실패: {state}")
        keys = call("POST", f"{base}/{name}/listKeys")
        out[role] = {"endpoint": acc["properties"]["endpoint"], "key": keys["key1"], "id": acc["id"]}
        print(f"[ok] {name} {acc['properties']['endpoint']}")

    env = ROOT / ".env"
    lines = [line for line in (env.read_text().splitlines() if env.exists() else []) if not line.startswith("CV_")]
    lines += [
        f"CV_TRAINING_ENDPOINT={out['train']['endpoint']}",
        f"CV_TRAINING_KEY={out['train']['key']}",
        f"CV_PREDICTION_ENDPOINT={out['pred']['endpoint']}",
        f"CV_PREDICTION_KEY={out['pred']['key']}",
        f"CV_PREDICTION_RESOURCE_ID={out['pred']['id']}",
    ]
    env.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[ok] 키를 {env} 에 저장 (커밋 금지)")


if __name__ == "__main__":
    main()
