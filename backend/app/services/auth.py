"""Password hashing, device tokens, teacher JWTs and login rate limiting."""
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt

from ..config import get_settings
from ..errors import TooManyRequests, Unauthorized

_SCRYPT = dict(n=2**14, r=8, p=1, dklen=32)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), **_SCRYPT)
    return hmac.compare_digest(digest.hex(), digest_hex)


# A dummy hash so unknown emails take as long as wrong passwords.
_DUMMY = hash_password(secrets.token_hex(8))


def new_device_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def token_matches(token: str | None, stored_hash: str) -> bool:
    return bool(token) and hmac.compare_digest(hash_token(token), stored_hash)


def issue_jwt(teacher_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(teacher_id), "iat": now, "exp": now + timedelta(hours=8)}
    return jwt.encode(payload, get_settings().secret_key, algorithm="HS256")


def decode_jwt(token: str) -> int:
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise Unauthorized("invalid or expired token")


class RateLimiter:
    """In-memory sliding window. Good enough for a single process."""

    def __init__(self, limit: int = 5, window_s: float = 60.0):
        self.limit, self.window = limit, window_s
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                raise TooManyRequests("too many login attempts, try again in a minute")
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter()


def check_login(email: str, password: str, stored_hash: str | None) -> None:
    login_limiter.hit(email.strip().lower())
    ok = verify_password(password, stored_hash or _DUMMY)
    if not (stored_hash and ok):
        raise Unauthorized("invalid email or password")
