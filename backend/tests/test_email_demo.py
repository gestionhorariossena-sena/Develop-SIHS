"""Correo SMTP de demo: solo APP_ENV=demo y puerto local sin TLS."""
from app.core.config import settings
from app.services.email_service import EmailService


def test_demo_local_permite_smtp_sin_credenciales(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "demo")
    monkeypatch.setattr(settings, "smtp_host", "host.docker.internal")
    monkeypatch.setattr(settings, "smtp_port", 54325)
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")
    assert EmailService.correo_demo_local()
    assert EmailService.smtp_configurado()


def test_fuera_de_demo_requiere_credenciales(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "smtp_host", "host.docker.internal")
    monkeypatch.setattr(settings, "smtp_port", 54325)
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")
    assert not EmailService.correo_demo_local()
    assert not EmailService.smtp_configurado()


def test_demo_no_permite_host_remoto_sin_credenciales(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "demo")
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.com")
    monkeypatch.setattr(settings, "smtp_port", 54325)
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")
    assert not EmailService.correo_demo_local()
    assert not EmailService.smtp_configurado()


def test_mailpit_del_compose_demo_no_exige_tls_ni_login(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "demo")
    monkeypatch.setattr(settings, "smtp_host", "mailpit")
    monkeypatch.setattr(settings, "smtp_port", 1025)
    monkeypatch.setattr(settings, "smtp_user", "")
    monkeypatch.setattr(settings, "smtp_password", "")
    assert EmailService.correo_demo_local() is True
    assert EmailService.smtp_configurado() is True

    enviados = []

    class SMTPDePrueba:
        def __init__(self, host, port, timeout=None):
            assert (host, port) == ("mailpit", 1025)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            raise AssertionError("Mailpit local no debe usar STARTTLS")

        def login(self, *args):
            raise AssertionError("Mailpit local no debe pedir credenciales")

        def sendmail(self, remitente, destinatarios, mensaje):
            enviados.append((remitente, destinatarios, mensaje))

    monkeypatch.setattr("app.services.email_service.smtplib.SMTP", SMTPDePrueba)
    EmailService.enviar_alta_aprendiz(
        destinatario_email="aprendiz@example.com",
        destinatario_nombre="Aprendiz Prueba",
        password_temporal="temporal-de-prueba",
        codigo_ficha="3407178",
    )
    assert len(enviados) == 1
    assert enviados[0][1] == ["aprendiz@example.com"]
