# 社交舞台（春酒 3D 卡通人偶版）

## 部署到 Vercel
推到 GitHub 的 main 分支後，Vercel 會自動部署。手動部署：
1. `vercel link`（選 III 團隊、專案 chunjiu-social-stage）
2. `vercel deploy --prod`

專案已綁定 Vercel Blob（環境變數 BLOB_READ_WRITE_TOKEN 已自動設定）。

## NPC 接 Ollama / vLLM（選用）
在 Vercel 專案的 Environment Variables 加上：
- `LLM_BASE_URL`：OpenAI 相容網址，例如 Ollama `http://你的主機:11434/v1`、vLLM `http://你的主機:8000/v1`
  （Vercel 伺服器要連得到，地端機器可用 Cloudflare Tunnel / ngrok 對外）
- `LLM_MODEL`：例如 `qwen3:8b`
- `LLM_API_KEY`：有設金鑰才需要
沒設定時，NPC 用內建腳本聊天。

## 檔案
- `avatar.js`：載入動漫角色底模，依照片特徵換髮色、膚色、衣服顏色，並做走路、坐下、揮手、跳舞等動作
- `models/*.vrm`：角色底模，來自 VRoid 官方的 CC0 範例角色（Sendagaya Shino、Sendagaya Shibu、Sakurada Fumiriya、Victoria Rubin），貼圖已縮小
- `extract.js`：從照片抓髮色、膚色、衣著顏色、髮長、眼鏡，只輸出參數（照片不上傳）
- `npc.js`：NPC 與接待／主持角色、腳本對話；`api/say.js`：聊天與 LLM 介接
