# image2-web 本地开发：前端 dev server(0.0.0.0:11030) + 图像代理后端(127.0.0.1:3001)
VP := ./node_modules/.bin/vp
RUN := .run
FRONT_PID := $(RUN)/front.pid
BACK_PID := $(RUN)/back.pid

.PHONY: dev-start dev-stop

$(RUN):
	@mkdir -p $(RUN)

# setsid 起新会话 → pid 即进程组 leader，dev-stop 用 kill -TERM -pid 连 vite 子进程一起收
dev-start: | $(RUN)
	@if [ -f $(BACK_PID) ] && kill -0 $$(cat $(BACK_PID)) 2>/dev/null; then \
		echo "后端已运行 pid $$(cat $(BACK_PID))"; \
	else \
		( set -a; . $(HOME)/.llm.env; set +a; exec setsid nohup node server/index.mjs ) > $(RUN)/back.log 2>&1 & echo $$! > $(BACK_PID); \
		echo "后端启动 pid $$(cat $(BACK_PID)) → $(RUN)/back.log"; \
	fi
	@if [ -f $(FRONT_PID) ] && kill -0 $$(cat $(FRONT_PID)) 2>/dev/null; then \
		echo "前端已运行 pid $$(cat $(FRONT_PID))"; \
	else \
		( exec setsid nohup $(VP) dev ) > $(RUN)/front.log 2>&1 & echo $$! > $(FRONT_PID); \
		echo "前端启动 pid $$(cat $(FRONT_PID)) → $(RUN)/front.log"; \
	fi
	@sleep 5
	@curl -s -m 5 -o /dev/null -w "后端 3001: %{http_code}\n" http://127.0.0.1:3001/api/health || true
	@curl -s -m 5 -o /dev/null -w "未登录 /v1/models: %{http_code}\n" http://127.0.0.1:3001/v1/models || true
	@curl -s -m 8 -o /dev/null -w "前端 11030: %{http_code}\n" http://127.0.0.1:11030/ || true

dev-stop:
	@for f in $(FRONT_PID) $(BACK_PID); do \
		if [ -f $$f ] && kill -0 $$(cat $$f) 2>/dev/null; then \
			p=$$(cat $$f); \
			kill -TERM -$$p 2>/dev/null || kill -TERM $$p 2>/dev/null; \
			echo "已停止 pid $$p ($$f)"; \
		fi; \
		rm -f $$f; \
	done
