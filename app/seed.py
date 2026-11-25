"""초기 꽃 5종(기능명세서 VIS-01의 분류 대상).

꽃말·관리법은 출처 확인 전 임시 문구다. 2번 팀원의 flower_catalog.json을 받으면 교체한다.
"""
from sqlalchemy.orm import Session

from .models import Flower

FLOWERS = [
    dict(flower_id="daisy", name="데이지", name_en="Daisy", meaning="순수, 희망",
         meaning_by_color={"white": "순수"},
         features="가운데가 노란 작은 두상화",
         care_info="물은 얕게 담아 자주 갈아주고, 물에 잠기는 잎은 떼어주세요."),
    dict(flower_id="dandelion", name="민들레", name_en="Dandelion", meaning="행복, 감사",
         meaning_by_color={"yellow": "행복"},
         features="노란 꽃이 진 뒤 솜털 씨앗이 생김",
         care_info="줄기가 약하니 얕은 화병에 꽂고 서늘한 곳에 두세요."),
    dict(flower_id="rose", name="장미", name_en="Rose", meaning="사랑, 애정",
         meaning_by_color={"red": "열정적인 사랑", "pink": "행복한 사랑", "white": "순결", "yellow": "우정"},
         features="겹겹의 꽃잎과 진한 향",
         care_info="줄기 끝을 사선으로 자르고 물은 매일 갈아주세요. 물에 잠기는 잎은 떼어냅니다."),
    dict(flower_id="tulip", name="튤립", name_en="Tulip", meaning="사랑의 고백, 배려",
         meaning_by_color={"red": "사랑의 고백", "pink": "애정", "white": "새로운 시작", "yellow": "밝은 마음"},
         features="컵 모양의 꽃, 빛을 따라 줄기가 휘어짐",
         care_info="서늘한 곳에 두고 물은 얕게 담아 자주 갈아주세요."),
    dict(flower_id="sunflower", name="해바라기", name_en="Sunflower", meaning="동경, 일편단심",
         meaning_by_color={"yellow": "동경과 응원"},
         features="크고 밝은 두상화",
         care_info="물을 많이 먹으니 수위를 자주 확인하고, 화병 물은 매일 갈아주세요."),
]


def seed_flowers(db: Session) -> None:
    for data in FLOWERS:
        if not db.get(Flower, data["flower_id"]):
            db.add(Flower(**data))
    db.commit()
