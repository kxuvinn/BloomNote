"""꽃 12종 = 모델이 구분하는 10종 + 민들레·안개꽃(모델에는 없어 직접 선택만 된다).
안개꽃은 2번 RAG 문서(flowers_seed.json)의 카드 데이터를 그대로 썼다.

꽃말·관리법은 출처 확인 전 임시 문구다. 2번 팀원의 꽃 설명(.md)을 받으면 교체한다.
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
    dict(flower_id="carnation", name="카네이션", name_en="Carnation", meaning="사랑, 감사, 존경",
         meaning_by_color={"red": "사랑과 존경", "pink": "감사", "white": "순결한 사랑"},
         features="프릴처럼 주름진 꽃잎이 겹겹이 모인 꽃",
         care_info="줄기 끝을 사선으로 자르고, 물은 이틀에 한 번 갈아주세요. 서늘한 곳에 두면 오래갑니다."),
    dict(flower_id="chrysanthemum", name="국화", name_en="Chrysanthemum", meaning="진실, 고결",
         meaning_by_color={"yellow": "진실", "white": "고결"},
         features="가는 꽃잎이 둥글게 겹쳐 핀 두상화",
         care_info="물에 잠기는 잎은 떼어내고, 화병 물은 이틀에 한 번 갈아주세요."),
    dict(flower_id="freesia", name="프리지아", name_en="Freesia", meaning="천진난만, 새로운 시작",
         meaning_by_color={"yellow": "천진난만"},
         features="깔때기 모양의 작은 꽃이 한쪽 줄기에 줄지어 피고 향이 강함",
         care_info="줄기 끝을 사선으로 자르고 물은 매일 갈아주세요. 직사광선은 피해주세요."),
    dict(flower_id="gerbera", name="거베라", name_en="Gerbera", meaning="희망, 도전",
         meaning_by_color={"red": "열정", "yellow": "희망", "pink": "친절"},
         features="선명한 색의 큰 두상화가 가는 줄기 하나에 핌",
         care_info="줄기가 무르기 쉬우니 물은 얕게(5cm 정도) 담고 자주 갈아주세요."),
    dict(flower_id="hydrangea", name="수국", name_en="Hydrangea", meaning="진심, 변하기 쉬운 마음",
         meaning_by_color={"blue": "진심", "pink": "강한 감정", "white": "정성"},
         features="작은 꽃이 공 모양으로 모여 핌",
         care_info="물을 많이 먹으니 화병 물을 넉넉히 채우고 매일 확인해 주세요."),
    dict(flower_id="lily", name="백합", name_en="Lily", meaning="순결, 존엄",
         meaning_by_color={"white": "순결", "pink": "애정"},
         features="나팔 모양의 큰 꽃과 짙은 향",
         care_info="꽃가루가 옷에 묻을 수 있으니 수술은 떼어내고, 화병 물은 이틀에 한 번 갈아주세요. 고양이에게는 독성이 있어 주의하세요."),
    dict(flower_id="babys-breath", name="안개꽃", name_en="Baby's breath", meaning="순수, 진실한 마음",
         meaning_by_color={},
         features="가는 줄기에 작은 흰 꽃이 구름처럼 모여 피는 채움꽃",
         care_info="깨끗한 물을 유지해요 (세균에 약함). 줄기 끝을 새로 잘라 바로 물에 꽂아요. 서늘한 곳. 말릴 때는 다른 꽃과 떨어진 통풍 잘 되는 곳",
         source="FloraLife, Old Farmer's Almanac"),
]


def seed_flowers(db: Session) -> None:
    for data in FLOWERS:
        if not db.get(Flower, data["flower_id"]):
            db.add(Flower(**data))
    db.commit()
