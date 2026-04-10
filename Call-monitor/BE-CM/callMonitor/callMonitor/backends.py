import ssl
try:
    import certifi
    _CAF = certifi.where()
except Exception:
    _CAF = None

from django.core.mail.backends.smtp import EmailBackend


class GmailSMTPBackend(EmailBackend):
    def _get_ssl_context(self):
        base = super()._get_ssl_context()
        if _CAF is None:
            return base
        if base is None:
            ctx = ssl.create_default_context(cafile=_CAF)
            return ctx
        try:
            base.load_verify_locations(cafile=_CAF)
        except Exception:
            pass
        return base


class UnverifiedSMTPBackend(EmailBackend):
    """
    Bypasses standard SSL verification. 
    Useful on cPanel servers where outbound SMTP (port 587) 
    is intercepted by a firewall using a self-signed certificate,
    which normally causes Python to throw an SSLCertVerificationError.
    """
    @property
    def ssl_context(self):
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        return context

