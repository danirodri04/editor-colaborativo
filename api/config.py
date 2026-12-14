from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    database_url: str
    api_secret: str

    # "portfolio" (por defecto): como hasta ahora, con invitados y login con GitHub.
    # "empresa": servidor propio para varias empresas (etapa 7): sin invitados ni GitHub,
    # login con usuario y contraseña, y cada empresa ve solo sus documentos.
    app_mode: Literal["portfolio", "empresa"] = "portfolio"

    # Login con GitHub (solo modo portfolio; en modo empresa pueden quedar vacías).
    # SecretStr evita que el secreto aparezca si alguien imprime la configuración o sale en un
    # error: se ve como '**********'.
    github_client_id: str = ""
    github_client_secret: SecretStr = SecretStr("")

    # Dirección del frontend (no es secreta). El navegador entra por acá y a esta dirección
    # vuelve GitHub después del login.
    app_url: str = "http://localhost:3000"

    @property
    def cookie_secure(self) -> bool:
        # Cookies "Secure" (solo viajan por HTTPS) cuando el sitio usa HTTPS, o sea en el deploy.
        return self.app_url.startswith("https://")


settings = Settings()
