"""project_site URL Configuration

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth.decorators import login_required
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from apps.users_app.views import pages

# ...


urlpatterns = [
    # YOUR PATTERNS
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    # Optional UI:
    path(
        "api/swagger/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path("catalog/", pages.catalog, name="catalog"),
    path(
        "catalogo/tienda/<slug:catalog_url>/",
        pages.catalog_by_shop,
        name="catalog_by_shop",
    ),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    path("common/", include("apps.common.urls")),
    path("user-gestion/", include("apps.users_app.urls")),
    path("business-gestion/", include("apps.business_app.urls")),
    path("client-gestion/", include("apps.clients_app.urls")),
    path("admin/", admin.site.urls),
    path("api-auth/", include("rest_framework.urls")),
    path("__debug__/", include("debug_toolbar.urls")),
    path("usuarios/", login_required(pages.usuarios), name="usuarios"),
    path("login/", pages.first_login, name="first_login"),
    path("accounts/login/", pages.first_login, name="account_login"),
    path("register/", pages.register, name="register"),
    path("index/", login_required(pages.user_redirect), name="index"),
    path("", pages.wholesale_catalog, name="catalog"),
    path("brands/", login_required(pages.brands), name="brands"),
    path("clients/", login_required(pages.clients), name="clients"),
    path("models/", login_required(pages.models), name="models"),
    path("shops/", login_required(pages.shops), name="shops"),
    path("products/", login_required(pages.products), name="products"),
    path(
        "create_products/",
        login_required(pages.create_products),
        name="create_products",
    ),
    path("catalog/", login_required(pages.catalog), name="catalogo"),
    path("wholesale_catalog/", pages.wholesale_catalog, name="wholesale_catalog"),
    path(
        "create_shop_products/",
        login_required(pages.create_shop_products),
        name="create_shop_products",
    ),
    path("pallets/", login_required(pages.pallets), name="pallets"),
    path(
        "pallets/<int:pallet_id>/detalle/",
        login_required(pages.pallet_detail),
        name="pallet_detail",
    ),
    path("shop_products/", login_required(pages.shop_products), name="shop_products"),
    path(
        "shop_products_auto/",
        login_required(pages.shop_products_auto),
        name="shop_products_auto",
    ),
    path(
        "create_sales_auto/",
        login_required(pages.create_sales_auto),
        name="create_sales_auto",
    ),
    path(
        "shop_products_move_auto/",
        login_required(pages.shop_products_move_auto),
        name="shop_products_move_auto",
    ),
    path(
        "shop_products_move_auto_movil/",
        login_required(pages.shop_products_move_auto_movil),
        name="shop_products_move_auto_movil",
    ),
    path(
        "shop_products_auto_movil/",
        login_required(pages.shop_products_auto_movil),
        name="shop_products_auto_movil",
    ),
    path(
        "create_sales_auto_movil/",
        login_required(pages.create_sales_auto_movil),
        name="create_sales_auto_movil",
    ),
    path(
        "edit_product_image_movil/",
        login_required(pages.edit_product_image_movil),
        name="edit_product_image_movil",
    ),
    path("inventario/", login_required(pages.inventario), name="inventario"),
    path(
        "inventario_entrada_log/",
        login_required(pages.inventario_entrada_log),
        name="inventario_entrada_log",
    ),
    path(
        "sales_products/", login_required(pages.sales_products), name="sales_products"
    ),
    path("sales/", login_required(pages.sales), name="sales"),
    path("group_sells/", login_required(pages.group_sells), name="group_sells"),
    path("inputs/", login_required(pages.inputs), name="inputs"),
    path("sales_tienda/", login_required(pages.sales_tienda), name="sales_tienda"),
    path("salescar/", login_required(pages.salescar), name="salescar"),
    path("outer_sale/", login_required(pages.outer_sale), name="outer_sale"),
    path("dashboard/", login_required(pages.dashboard), name="dashboard"),
    path("redireccionar/", login_required(pages.user_redirect), name="redireccionar"),
]

# This is for serving media on development stages
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
