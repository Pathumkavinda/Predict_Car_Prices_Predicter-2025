# app/middleware.py
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
import logging

logger = logging.getLogger(__name__)

class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Check for token in cookies
        token = request.cookies.get("auth_token")
        
        if token:
            # If token found in cookie, add it to the Authorization header
            logger.info(f"Found auth_token cookie, adding to Authorization header")
            # We need to modify the request headers
            # FastAPI request headers are immutable, so we need this workaround
            request.scope["headers"] = [
                (b"authorization", f"Bearer {token}".encode("utf-8")),
                *[
                    (key, value)
                    for key, value in request.scope["headers"]
                    if key.decode("utf-8").lower() != "authorization"
                ],
            ]
        
        # Process the request and get the response
        response = await call_next(request)
        return response