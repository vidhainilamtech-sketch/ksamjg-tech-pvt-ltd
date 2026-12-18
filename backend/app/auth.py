import os
from datetime import datetime, timedelta, timezone
import bcrypt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.orm import Session
from .database import get_db
from .models import User

SECRET_KEY = os.getenv("SECRET_KEY", "change-me-in-production-ksamjg")
ALGORITHM = "HS256"
TOKEN_MINUTES = 60 * 12

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode(), hashed.encode())


def create_token(user: User) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=TOKEN_MINUTES)
    return jwt.encode({"sub": str(user.id), "exp": exp}, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    err = HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session",
                        headers={"WWW-Authenticate": "Bearer"})
    try:
        uid = int(jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])["sub"])
    except (JWTError, KeyError, ValueError):
        raise err
    user = db.get(User, uid)
    if not user or not user.is_active:
        raise err
    return user


def require(*perms: str):
    """Allow if the user is Super Admin or holds ANY of the given permissions."""
    def dep(request: Request, user: User = Depends(get_current_user)) -> User:
        if user.is_super or any(p in user.perms for p in perms):
            if request.method not in ("GET", "HEAD", "OPTIONS") and user.role and user.role.read_only:
                raise HTTPException(status.HTTP_403_FORBIDDEN, "View-only login: you can see everything but cannot change it")
            return user
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have permission for this action")
    return dep
