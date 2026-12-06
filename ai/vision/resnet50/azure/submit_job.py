"""
Azure ML 에 데이터 등록 + GPU 클러스터 준비 + 학습 작업 제출.

    python azure/submit_job.py                         # 데이터 등록 + 학습 제출
    python azure/submit_job.py --skip-data --data-version 20261125-1   # 이미 등록한 데이터로 다시 학습
    python azure/submit_job.py --download <job 이름>    # 끝난 작업의 outputs/ 내려받기

GPU 클러스터는 최소 노드 0 으로 만들어, 작업이 끝나고 몇 분 뒤 자동으로 꺼진다(대기 비용 없음).
"""
import argparse
import time
from pathlib import Path

from azure.ai.ml import Input, MLClient, command
from azure.ai.ml.constants import AssetTypes
from azure.ai.ml.entities import AmlCompute, Data, Environment
from azure.identity import DefaultAzureCredential, InteractiveBrowserCredential

ROOT = Path(__file__).resolve().parents[1]


def client():
    try:
        cred = DefaultAzureCredential(exclude_interactive_browser_credential=False)
        cred.get_token("https://management.azure.com/.default")
    except Exception:
        cred = InteractiveBrowserCredential()
    return MLClient.from_config(credential=cred, path=str(ROOT / "config.json"))


def ensure_cluster(ml: MLClient, name: str, size: str, low_priority: bool):
    try:
        c = ml.compute.get(name)
        print(f"[compute] 사용: {c.name} ({c.size})")
        return
    except Exception:
        pass
    print(f"[compute] 생성: {name} ({size}, 최소 0 / 최대 1 노드)")
    ml.compute.begin_create_or_update(AmlCompute(
        name=name, size=size, min_instances=0, max_instances=1,
        idle_time_before_scale_down=300,               # 5분 놀면 자동 종료
        tier="low_priority" if low_priority else "dedicated",
    )).result()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default=str(ROOT / "data" / "flowers_split"))
    ap.add_argument("--data-name", default="flowers-split")
    ap.add_argument("--data-version", default=time.strftime("%Y%m%d-%H%M"))
    ap.add_argument("--skip-data", action="store_true", help="데이터 등록 건너뛰기 (--data-version 지정)")
    ap.add_argument("--compute", default="gpu-t4")
    ap.add_argument("--size", default="Standard_NC4as_T4_v3")
    ap.add_argument("--low-priority", action="store_true", help="저우선순위(Spot) 노드: 싸지만 중간에 회수될 수 있음")
    ap.add_argument("--epochs-head", type=int, default=8)
    ap.add_argument("--epochs-ft", type=int, default=12)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--train-args", default="", help="학습 스크립트에 그대로 넘길 옵션 (예: \"--img 384 --unfreeze-layer3\")")
    ap.add_argument("--note", default="", help="작업 이름에 붙일 메모 (예: 200장-5종)")
    ap.add_argument("--multilabel", action="store_true", help="다중 라벨 학습 (src/train_multilabel.py)")
    ap.add_argument("--stream", action="store_true", help="로그를 터미널로 따라보기")
    ap.add_argument("--download", metavar="JOB_NAME", help="끝난 작업의 outputs 내려받기")
    args = ap.parse_args()

    ml = client()

    if args.download:
        dst = ROOT / "runs" / args.download
        ml.jobs.download(args.download, output_name="default", download_path=str(dst))
        print(f"[ok] {dst}")
        return

    if not args.skip_data:
        print(f"[data] 업로드: {args.data_dir} -> {args.data_name}:{args.data_version}")
        ml.data.create_or_update(Data(
            name=args.data_name, version=args.data_version, path=args.data_dir,
            type=AssetTypes.URI_FOLDER, description="BloomNote 꽃 분류 데이터 (split.csv 포함)",
        ))

    ensure_cluster(ml, args.compute, args.size, args.low_priority)

    env = Environment(
        name="bloomnote-pytorch",
        image="mcr.microsoft.com/azureml/openmpi4.1.0-cuda11.8-cudnn8-ubuntu22.04:latest",
        conda_file=str(ROOT / "environment" / "conda.yaml"),
    )

    job = command(
        code=str(ROOT / "src"),
        command=(
            ("python train_multilabel.py --data ${{inputs.data}} --out ./outputs " if args.multilabel else
             "python train.py --data ${{inputs.data}} --out ./outputs --export-onnx ")
            + f"--epochs-head {args.epochs_head} --epochs-ft {args.epochs_ft} --batch {args.batch} {args.train_args}".rstrip()
        ),
        inputs={"data": Input(type=AssetTypes.URI_FOLDER, path=f"azureml:{args.data_name}:{args.data_version}")},
        environment=env,
        compute=args.compute,
        experiment_name="bloomnote-resnet50-multilabel" if args.multilabel else "bloomnote-resnet50",
        display_name=f"resnet50{'-multilabel' if args.multilabel else ''} {args.data_version} {args.note}".strip(),
    )
    submitted = ml.jobs.create_or_update(job)
    print(f"[job] {submitted.name}\n[studio] {submitted.studio_url}")
    if args.stream:
        # ml.jobs.stream()은 이 작업 영역의 저장소 방식에서 로그 주소 만들기에 실패해서, 상태만 1분마다 확인한다
        last, t0 = None, time.time()
        while True:
            status = ml.jobs.get(submitted.name).status
            if status != last:
                print(f"[{(time.time() - t0) / 60:5.1f}분] {status}", flush=True)
                last = status
            if status in ("Completed", "Failed", "Canceled", "NotResponding"):
                break
            time.sleep(60)
        dst = ROOT / "runs" / submitted.name
        if status == "Completed":
            ml.jobs.download(submitted.name, output_name="default", download_path=str(dst))
            print(f"[download] {dst}/artifacts/outputs")
        else:
            ml.jobs.download(submitted.name, all=True, download_path=str(dst / "logs"))
            print(f"[logs] {dst}/logs  (user_logs/std_log.txt 확인)")


if __name__ == "__main__":
    main()
