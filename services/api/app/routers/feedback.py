from typing import Annotated

from fastapi import APIRouter, Depends, Header

from app.models.feedback import FeedbackInput, FeedbackList, FeedbackReceipt
from app.services import feedback
from app.services.accounts import AccountBackend, AccountError, get_accounts

router = APIRouter(tags=["feedback"])
Accounts = Annotated[AccountBackend, Depends(get_accounts)]


def optional_account(
    accounts: Accounts, authorization: Annotated[str | None, Header()] = None
) -> str | None:
    """Con sesión, el id anónimo de la cuenta; sin sesión o con una vencida, None (no bloquea)."""
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    try:
        return feedback.anonymous_id(accounts.user(token).id)
    except AccountError:
        return None


@router.post(
    "/feedback", response_model=FeedbackReceipt, response_model_by_alias=True, status_code=201
)
def post_feedback(
    body: FeedbackInput, account_id: Annotated[str | None, Depends(optional_account)]
) -> FeedbackReceipt:
    """Manda una respuesta del chat a revisión humana. No guarda datos personales."""
    return FeedbackReceipt(id=feedback.add(body, account_id).id)


@router.get("/feedback", response_model=FeedbackList, response_model_by_alias=True)
def get_feedback() -> FeedbackList:
    """PROTO: lista abierta para revisar; sin panel ni permisos de moderación todavía."""
    return FeedbackList(items=feedback.list_all())
