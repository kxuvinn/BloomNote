"""모든 에러 응답은 { error_code, message } 형식."""
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        self.status, self.code, self.message = status, code, message


def bad_request(message: str) -> ApiError:
    return ApiError(400, "INVALID_REQUEST", message)


def forbidden(message: str = "접근 권한이 없습니다.") -> ApiError:
    return ApiError(403, "FORBIDDEN", message)


def not_found(message: str = "대상을 찾을 수 없습니다.") -> ApiError:
    return ApiError(404, "NOT_FOUND", message)


def _response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error_code": code, "message": message})


def register(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    def api_error(_, e: ApiError):
        return _response(e.status, e.code, e.message)

    @app.exception_handler(RequestValidationError)
    def invalid(_, e: RequestValidationError):
        first = e.errors()[0]
        field = ".".join(str(p) for p in first["loc"][1:]) or str(first["loc"][0])
        return _response(400, "INVALID_REQUEST", f"{field}: {first['msg']}")

    @app.exception_handler(HTTPException)
    def http_error(_, e: HTTPException):
        code = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(e.status_code, "ERROR")
        return _response(e.status_code, code, str(e.detail))

    @app.exception_handler(Exception)
    def unexpected(_, e: Exception):
        # 예상 못 한 에러도 JSON으로 돌려줘야 앱이 "연결 실패"로 착각하지 않는다.
        # 원인(traceback)은 서버 로그(Azure 로그 스트림)에 그대로 찍힌다.
        return _response(500, "INTERNAL_ERROR", f"서버 오류가 발생했습니다. ({type(e).__name__})")
