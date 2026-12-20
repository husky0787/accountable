# Sales CRM domain package.
from backend.crm.search import router as search_router

EXTRA_ROUTERS = (search_router,)
