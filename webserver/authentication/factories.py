import datetime
import secrets

import factory
import faker
from allauth.idp.oidc.models import Client, Token
from django.contrib.auth.hashers import make_password
from django.utils import timezone
from factory.django import DjangoModelFactory

from authentication import models
from authentication.oauth_server import CLI_CLIENT_ID, SCENES_WRITE_SCOPE

fake = faker.Faker()


class BaseFactory[T](DjangoModelFactory):
    @classmethod
    def create(cls, **kwargs) -> T:
        return super().create(**kwargs)


class CustomUserFactory(BaseFactory[models.CustomUser]):
    """Factory for CustomUser objects."""

    email = factory.LazyFunction(fake.email)
    # DjangoModelFactory bypasses create_user, which would leave a blank password
    # that Django counts as usable; real accounts have an unusable one.
    password = factory.LazyFunction(lambda: make_password(None))

    class Meta:
        model = models.CustomUser


def issue_access_token(
    user: models.CustomUser | None,
    *,
    scopes: str = SCENES_WRITE_SCOPE,
    lifetime: datetime.timedelta = datetime.timedelta(hours=1),
) -> str:
    """An access token for the CLI's client, stored as the token endpoint would."""
    value = secrets.token_urlsafe()
    token = Token(
        type=Token.Type.ACCESS_TOKEN,
        client=Client.objects.get(id=CLI_CLIENT_ID),
        user=user,
        scopes=scopes,
        expires_at=timezone.now() + lifetime,
    )
    token.set_value(value)
    token.save()
    return value
