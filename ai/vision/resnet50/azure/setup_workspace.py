"""
이미 있는 리소스 그룹 안에 Azure Machine Learning 작업 영역(workspace)을 만들고
config.json 을 저장한다. 한 번만 실행하면 된다.

    az login                      # 또는 브라우저 로그인 창이 뜸
    python azure/setup_workspace.py --subscription <구독 ID> --resource-group <리소스 그룹> \
        --name bloomnote-ml --location koreacentral

작업 영역을 만들면 Storage Account(Blob), Key Vault, Application Insights가 같은 리소스 그룹에
함께 생긴다. 데이터는 이 Storage Account(=Blob)에 올라간다.
"""
import argparse
import json
from pathlib import Path

from azure.ai.ml import MLClient
from azure.ai.ml.entities import Workspace
from azure.identity import DefaultAzureCredential, InteractiveBrowserCredential


def credential():
    try:
        cred = DefaultAzureCredential(exclude_interactive_browser_credential=False)
        cred.get_token("https://management.azure.com/.default")
        return cred
    except Exception:
        return InteractiveBrowserCredential()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--subscription", required=True)
    ap.add_argument("--resource-group", required=True)
    ap.add_argument("--name", default="bloomnote-ml")
    ap.add_argument("--location", default="koreacentral")
    args = ap.parse_args()

    ml = MLClient(credential(), args.subscription, args.resource_group)
    try:
        ws = ml.workspaces.get(args.name)
        print(f"[skip] 이미 있음: {ws.name}")
    except Exception:
        print(f"[create] {args.name} ({args.location}) ... 몇 분 걸림")
        ws = ml.workspaces.begin_create(
            Workspace(name=args.name, location=args.location, display_name="BloomNote ML",
                      description="BloomNote 꽃 분류 ResNet50")
        ).result()
        print(f"[ok] {ws.name}")

    cfg = {"subscription_id": args.subscription, "resource_group": args.resource_group, "workspace_name": ws.name}
    Path("config.json").write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    print("[ok] config.json 저장 (GitHub에 올려도 비밀값은 없음)")


if __name__ == "__main__":
    main()
