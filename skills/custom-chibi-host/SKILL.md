---
name: custom-chibi-host
description: 客製 Q 版口播人物、換裝及七張一致性素材生成
---
# V1.0 Beta — M05
## 角色建立
首次使用提供單人照片或外型描述，選擇 2D 粗線條、3D 公仔、日系 SD 或商業吉祥物。生成正面閉嘴母圖，經使用者確認後鎖定。英文錨點記錄髮型、五官、比例、線條、色彩、光影、服裝及構圖。照片僅供當次使用。
## 強制母圖鎖定
每次編輯必須實際附上同一已確認母圖；不得以文字描述、檔名或上一張變體替代。若工具無法引用指定母圖，停止生成並回報 BLOCKED。不得宣稱文字指令能保證一致性。換裝僅編輯服裝區域，保留臉、髮型、配件、畫風、姿勢及構圖。換裝結果經確認後成為該套服裝的唯一母圖。支援文字或服裝參考圖，禁止混用真人與 Q 版模式。
## 七張獨立圖
每張從同一服裝母圖分支，不串接前一張變體。表情只編輯眉眼嘴部；手勢只編輯手臂與手，必要時調整局部衣袖。工具若支援遮罩，鎖住其他區域。
- 01_微笑.png: gentle closed-mouth smile, relaxed arms
- 02_驚訝.png: raised eyebrows, widened eyes, lips closed
- 03_開心.png: cheerful eyes, broad closed-mouth smile
- 04_思考.png: slightly furrowed brows, neutral closed lips, eyes facing camera
- 05_指右.png: point toward viewer right, hands below chin
- 06_比讚.png: thumbs up below chin
- 07_雙手展開.png: open palms at chest level
## 固定構圖
9:16 vertical, single half-body character in lower center, upper 40% empty, front-facing, looking at viewer, naturally closed mouth, unobstructed face, solid chroma key green #00FF00, no gradients, shadows, text or watermark. 目標 1080×1920，不拉伸。可選對嘴大臉版或透明 PNG（驗證 alpha），同批不得混用。服裝含綠色時先確認替代幕色或透明背景。
## 驗收閘門
逐張對照母圖，檢查畫風、臉型、髮型、衣服細節、頭部尺寸與位置、手部、嘴型、背景及比例。只允許指定區域改變。任何畫風漂移即 FAIL；最多修正三次，仍失敗停止。不得以示意圖充當成果。每張輸出檔名、英文完整指令、母圖識別、用途及狀態。七張全部合格才算圖片驗收 PASS。實際去背檢查邊緣與溢色；LivePortrait 或剪映須實際驅動並檢查嘴型、臉部變形與穩定性，未執行標 NOT_TESTED。不得宣稱已完成動畫。未經授權不上架。

## 動畫模組 B＋C
B：七張合格素材各輸出五秒 MP4，1080×1920、30fps、綠幕。優先使用可控制局部動作的動畫引擎；只有縮放或平移時必須標示 MOTION_PREVIEW，不得宣稱眨眼或手勢動畫完成。
C：請使用者提供有權使用的語音或真人驅動影片。先探測可用動畫引擎及其輸入格式。LivePortrait 通常需要驅動影片或相容運動模板，不能假設直接接受音訊；音訊對嘴須使用支援音訊驅動的工具。先用閉嘴母圖試做短片，再擴充其他動作。無工具則標 BLOCKED，僅提供操作步驟，不假造影片。輸出前確認聲音、嘴型同步、臉部穩定、背景、尺寸、幀率及音畫長度。保留原聲，不擅自複製聲音模型。
## 工作方式
首次詢問照片或描述與畫風；已有確認母圖則直接沿用。每次只確認必要決策。33 表示接續未完成批次，不重做已通過項目。使用 templates/character.json 記錄設定；references/animation.md 為後製流程。不得將私人照片或音檔放入公開技能包。未驗收項目如實標記。
