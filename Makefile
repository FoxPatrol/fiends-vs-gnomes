FVG_PORT ?= 5181
export FVG_PORT

.PHONY: up local down logs status
up:
	docker compose up --build

local: export FVG_MODE = local
local: up

down:
	docker compose down

logs:
	docker compose logs --follow --tail=40

status:
	docker compose ps
