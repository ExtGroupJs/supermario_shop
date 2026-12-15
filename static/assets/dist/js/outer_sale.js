var load = document.getElementById("load");
const csrfToken = document.cookie
  .split(";")
  .find((c) => c.trim().startsWith("csrftoken="))
  ?.split("=")[1];

// Global axios timeout to prevent hanging requests
axios.defaults.timeout = 10000; // 10 seconds

let selectedShopId = localStorage.getItem("selectedShopId");
let url = "/business-gestion/shop-products/";
const clientsUrl = "/client-gestion/clients/";

let productosSeleccionados = [];
let importe_total = 0;
let clientesRegistrados = [];
let selectedClientId = null;
let lastSellGroupId = null;
const defaultProductImage = document.getElementById("productImagen")?.src || "";
let currentPaymentMethod = null; // 'Z' or 'U'
let isClienteVip = false; // VIP checkbox state
let allProductsLoaded = false;

// Payment method selection handler
$(document).ready(function () {
  // Initialize payment method selector
  $("#payment_method").select2({
    dropdownParent: $("#ventaForm"),
    theme: "bootstrap4",
    placeholder: "— Seleccione método de pago —",
    allowClear: false,
    width: "100%",
  });

  $("#payment_method").on("change", function () {
    const method = $(this).val();
    
    // If payment method changes and there are products in the table, show confirmation
    if (currentPaymentMethod && method && currentPaymentMethod !== method && productosSeleccionados.length > 0) {
      Swal.fire({
        title: "Cambiar método de pago",
        text: "Se perderán los productos agregados en la tabla. ¿Desea continuar?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Sí, cambiar",
        cancelButtonText: "Cancelar",
      }).then((result) => {
        if (result.isConfirmed) {
          currentPaymentMethod = method || null;
          updatePaymentMethodUI();
          toggleProductSearchEnabled();
          // Clear the table
          productosSeleccionados = [];
          actualizarTabla();
        } else {
          // Revert the select2 to previous value
          $("#payment_method").val(currentPaymentMethod).trigger("change.select2");
        }
      });
    } else {
      currentPaymentMethod = method || null;
      updatePaymentMethodUI();
      toggleProductSearchEnabled();
    }
  });

  // VIP checkbox handler
  $("#cliente_vip").on("change", function () {
    isClienteVip = $(this).is(":checked");
    updatePaymentMethodUI();
    // Recalculate prices for all products in table if VIP status changes
    if (productosSeleccionados.length > 0) {
      recalcularPreciosTabla();
    }
  });

  cargarClientes();
});

function updatePaymentMethodUI() {
  const display = $("#payment_method_display");
  const help = $("#paymentMethodHelp");

  if (currentPaymentMethod === "Z") {
    display.html('<span class="badge badge-info">ZELLE</span>');
  } else if (currentPaymentMethod === "U") {
    display.html('<span class="badge badge-success">USD' + (isClienteVip ? ' (VIP: sin recargo)' : ' (+15%)') + '</span>');
  } else {
    display.html('<span class="text-muted">Sin seleccionar</span>');
    help.text("Debe seleccionar un método de pago antes de buscar productos.");
  }

  // Update displayed price if a product is selected
  if (especificProducto && especificProducto.sell_price) {
    const precioMostrar = calcularPrecioConMarkup(especificProducto.sell_price);
    $("#productoDescripcionPrec").text(
      `Precio: $${precioMostrar.toFixed(currentPaymentMethod === "U" && !isClienteVip ? 0 : 2)}`,
    );
  }
}

function toggleProductSearchEnabled() {
  const productoSelect = $("#producto");
  const agregarBtn = $("#agregarProducto");
  const cantidadInput = $("#cantidad");

  if (currentPaymentMethod) {
    productoSelect.prop("disabled", false);
    agregarBtn.prop("disabled", false);
    cantidadInput.prop("disabled", false);
    // Load products if not already loaded
    if (!allProductsLoaded) {
      cargarProductos();
      allProductsLoaded = true;
    }
  } else {
    productoSelect.prop("disabled", true);
    agregarBtn.prop("disabled", true);
    cantidadInput.prop("disabled", true);
    productoSelect
      .empty()
      .append('<option value="">— Seleccione método de pago primero —</option>')
      .trigger("change");
    productosSeleccionados = [];
    actualizarTabla();
  }
}

// Calculate unit price with USD markup if applicable
function calcularPrecioConMarkup(precioBase) {
  try {
    const base = Number(precioBase);
    if (currentPaymentMethod === "U" && !isClienteVip) {
      // USD: add 15% markup to unit price, round UP to next integer
      // VIP clients skip the markup
      return Math.ceil(base * 1.15);
    }
    // ZELLE or VIP: base price (keep decimals)
    return Math.round(base * 100) / 100;
  } catch (e) {
    console.error("Error calculando precio:", e);
    return null;
  }
}

// Calculate importe = precio * cantidad (precio already includes markup)
function calcularImporte(precioConMarkup, cantidad) {
  try {
    return Math.round(Number(precioConMarkup) * Number(cantidad) * 100) / 100;
  } catch (e) {
    console.error("Error calculando importe:", e);
    return null;
  }
}

// Format importe for display - returns empty string if null
function formatearImporte(importe) {
  if (importe === null || importe === undefined || isNaN(importe)) {
    return "";
  }
  return "$" + importe.toFixed(2);
}

// Check if any product has invalid importe
function hayImportesInvalidos() {
  return productosSeleccionados.some(
    (item) =>
      item.importe === null ||
      item.importe === undefined ||
      isNaN(item.importe),
  );
}

function buildComprobanteText({
  saleId,
  productos,
  clientName,
  paymentMethod,
  discount,
  extraInfo,
  title = "COMPROBANTE DE VENTA",
}) {
  const paymentMethodName = paymentMethod === "Z" ? "Zelle" : "USD";
  const grossTotal = productos.reduce(
    (acc, item) => acc + Number(item.importe || 0),
    0,
  );
  const netTotal = Math.max(grossTotal - Number(discount || 0), 0);
  const dateStr = new Date().toLocaleString("es-VE");

  const productLines = productos
    .map((item, index) => {
      const unitPrice = Number(item.precio || 0); // already includes markup for USD
      const quantity = Number(item.cantidad || 0);
      const subtotal = Number(item.importe || 0);
      return [
        `${index + 1}. ${item.producto}`,
        `   Cantidad: ${quantity}`,
        `   Precio unitario: $${unitPrice.toFixed(2)}`,
        `   Importe: $${subtotal.toFixed(2)}`,
      ].join("\n");
    })
    .join("\n\n");

  const headerLines = [
    title,
    `Nro: ${String(saleId || "N/A")}`,
    `Fecha: ${dateStr}`,
  ];

  if (clientName) {
    headerLines.push(`Cliente: ${clientName}`);
  }

  if (paymentMethod) {
    headerLines.push(`Metodo de pago: ${paymentMethodName}`);
  }

  return [
    ...headerLines,
    "------------------------------",
    "PRODUCTOS:",
    productLines,
    "------------------------------",
    `Subtotal: $${grossTotal.toFixed(2)}`,
    `Descuento: $${Number(discount || 0).toFixed(2)}`,
    `Total: $${netTotal.toFixed(2)}`,
    `Notas: ${extraInfo || ""}`,
  ].join("\n");
}

function buildComprobanteHtml(comprobanteText) {
  return `
    <div id="sale-comprobante" style="text-align:left;max-height:360px;overflow:auto;">
      <pre style="white-space:pre-wrap;font-family:monospace;margin:0;">${escapeHtml(comprobanteText)}</pre>
    </div>
  `;
}

async function copiarComprobante(comprobanteText) {
  const text = (comprobanteText || "").trim();

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const successful = document.execCommand("copy");
    document.body.removeChild(textarea);
    return successful;
  } catch (error) {
    return false;
  }
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.innerText = text;
  return div.innerHTML;
}

async function mostrarComprobanteConCopia(titulo, comprobanteText) {
  const result = await Swal.fire({
    icon: "success",
    title: titulo,
    html: buildComprobanteHtml(comprobanteText),
    width: 700,
    showDenyButton: true,
    confirmButtonText: "Copiar comprobante",
    denyButtonText: "Cerrar",
  });

  if (result.isConfirmed) {
    const copied = await copiarComprobante(comprobanteText);
    if (copied) {
      await Swal.fire({
        icon: "success",
        title: "Comprobante copiado",
        text: "El comprobante se copio al portapapeles.",
        showConfirmButton: false,
        timer: 4000,
      });
    } else {
      await Swal.fire({
        icon: "error",
        title: "No se pudo copiar",
        text: "No fue posible copiar el comprobante automaticamente.",
        showConfirmButton: false,
        timer: 4000,
      });
    }
  }
}

// Clientes registrados
function cargarClientes() {
  const params = { page_size: 100 };
  if (selectedShopId) {
    params.shop = selectedShopId;
  }

  axios
    .get(clientsUrl, { params })
    .then((res) => {
      clientesRegistrados = res.data.results || [];
      const select = $("#client_select");

      clientesRegistrados.forEach((cliente) => {
        const label = cliente.phone
          ? `${cliente.name} - ${cliente.phone}`
          : cliente.name;
        select.append(new Option(label, cliente.id));
      });

      select.select2({
        dropdownParent: $("#ventaForm"),
        theme: "bootstrap4",
        placeholder: "— Nuevo cliente —",
        allowClear: true,
        width: "100%",
      });
      select.on("change", onClienteChange);
    })
    .catch((error) => {
      console.error("Error al cargar clientes:", error);
    });
}

function onClienteChange() {
  const id = $("#client_select").val();

  if (!id) {
    selectedClientId = null;
    $("#client").val("").prop("readonly", false);
    $("#client_phone").val("").prop("readonly", false);
    return;
  }

  const cliente = clientesRegistrados.find((c) => String(c.id) === String(id));
  if (!cliente) {
    return;
  }

  selectedClientId = cliente.id;
  $("#client").val(cliente.name).prop("readonly", true);
  $("#client_phone")
    .val(cliente.phone || "")
    .prop("readonly", true);
}

// Función para cargar productos
function cargarProductos() {
  load.hidden = false;
  const params = {};
  params.quantity__gte = 1;
  params.shop = selectedShopId;
  axios
    .get(url, { params })
    .then((res) => {
      const productos = res.data.results;
      const select = $("#producto");
      select.empty();
      select.append(new Option("— Seleccione un producto —", "", true, true));

      productos.forEach((producto) => {
        if (producto.quantity > 0) {
          select.append(
            new Option(`${producto.__repr__}`, producto.id, false, false),
          );
        }
      });

      // Initialize select2 for producto
      select.select2({
        dropdownParent: $("#ventaForm"),
        theme: "bootstrap4",
        placeholder: "— Seleccione un producto —",
        allowClear: true,
        width: "100%",
      });

      // Reset to first option
      select.val("").trigger("change");

      // Load first product if available
      if (productos.length > 0) {
        cargarProductoEspecifico(productos[0].id);
      } else {
        load.hidden = true;
      }
    })
    .catch((error) => {
      load.hidden = true;
      console.error("Error al cargar productos:", error);
    });
}

let especificProducto;
function cargarProductoEspecifico(id) {
  if (!id) {
    load.hidden = true;
    $("#productoDescripcionExt").text("Existencia: 0");
    $("#productoDescripcionPrec").text("Precio: $0");
    mostrarImagenesProducto(null);
    return;
  }

  axios
    .get(url + id + "/")
    .then((res) => {
      especificProducto = res.data;
      $("#productoDescripcionExt").text(
        `Existencia: ${especificProducto.quantity}`,
      );
      const precioMostrar = calcularPrecioConMarkup(especificProducto.sell_price);
      $("#productoDescripcionPrec").text(
        `Precio: $${precioMostrar.toFixed(currentPaymentMethod === "U" ? 0 : 2)}`,
      );
      mostrarImagenesProducto(especificProducto?.product);

      // Set default quantity to 1
      $("#cantidad")
        .val(1)
        .prop("max", especificProducto.quantity)
        .prop("min", 1);

      load.hidden = true;
    })
    .catch((error) => {
      mostrarImagenesProducto(null);
      load.hidden = true;
      console.error("Error al cargar productos:", error);
      // Clear product info on error
      $("#productoDescripcionExt").text("Existencia: 0");
      $("#productoDescripcionPrec").text("Precio: $0");
      $("#cantidad").val(1);
      especificProducto = null;
    });
}

// Muestra el carrusel con la imagen principal y la galería del producto
function mostrarImagenesProducto(producto) {
  const contenedor = document.getElementById("productImagen");
  if (!contenedor) {
    return;
  }

  contenedor.innerHTML = carruselProductoHtml(producto, {
    altura: 200,
    imagenPorDefecto: contenedor.dataset.imagenPorDefecto || "",
  });
  inicializarCarruselesProducto(contenedor);
}

// Agregar producto a la lista
$("#agregarProducto").on("click", function () {
  const productoId = $("#producto").val();
  const cantidad = $("#cantidad").val();

  if (!currentPaymentMethod) {
    Swal.fire({
      icon: "warning",
      title: "Método de pago requerido",
      text: "Debe seleccionar un método de pago antes de agregar productos.",
    });
    return;
  }

  if (!productoId || !especificProducto) {
    Swal.fire({
      icon: "error",
      title: "Error",
      text: "Debe seleccionar un producto válido.",
    });
    return;
  }

  const cantidadNum = parseInt(cantidad);
  if (
    isNaN(cantidadNum) ||
    cantidadNum < 1 ||
    cantidadNum > especificProducto.quantity
  ) {
    $("#cantidad").focus().select().addClass("is-invalid");
    Swal.fire({
      icon: "error",
      title: "Error",
      text: `La cantidad debe estar entre 1 y ${especificProducto.quantity}.`,
    });
    return;
  } else {
    $("#cantidad").removeClass("is-invalid");
  }

  const producto = $("#producto option:selected").text();
  const precioBase = especificProducto.sell_price;
  const precio = calcularPrecioConMarkup(precioBase); // precio with markup for USD
  const status = "preventa";
  const importe = calcularImporte(precio, cantidadNum); // importe = precio * cantidad
  const pallet = especificProducto.pallet_label || "";

  if (precio === null || importe === null) {
    Swal.fire({
      icon: "error",
      title: "Error de cálculo",
      text: "No se pudo calcular el precio/importe. Intente nuevamente o contacte al administrador.",
    });
    return;
  }

  if (!existe()) {
    productosSeleccionados.push({
      id: productoId,
      producto,
      pallet,
      cantidad: cantidadNum,
      precio, // unit price with markup
      precioBase, // store base price for reference
      importe,
      status,
    });
    actualizarTabla();
  } else {
    Swal.fire({
      icon: "error",
      title: "Error",
      text: `El producto ya fue agregado.`,
    });
  }
});

function existe() {
  let exist = false;
  productosSeleccionados.forEach((item) => {
    if (item.id === $("#producto").val()) {
      exist = true;
    }
  });
  return exist;
}

// Recalculate prices for all products in table (when VIP status changes)
function recalcularPreciosTabla() {
  productosSeleccionados.forEach((item) => {
    const precioBase = item.precioBase || item.precio; // fallback to current price if base not stored
    const nuevoPrecio = calcularPrecioConMarkup(precioBase);
    const nuevoImporte = calcularImporte(nuevoPrecio, item.cantidad);
    item.precio = nuevoPrecio;
    item.importe = nuevoImporte;
  });
  actualizarTabla();
}

// Actualizar la tabla de productos seleccionados
function actualizarTabla() {
  importe_total = 0;
  const tbody = $("#productosTable tbody");
  const showimport = document.getElementById("impTotal");
  tbody.empty();

  let hasInvalidImporte = false;

  productosSeleccionados.forEach((item) => {
    if (item.importe !== null && !isNaN(item.importe)) {
      importe_total += item.importe;
    } else {
      hasInvalidImporte = true;
    }
    tbody.append(`
            <tr>
                <td>${item.producto}</td>
                <td>${item.pallet || ""}</td>
                <td>${item.cantidad}</td>
                <td>$${item.precio.toFixed(2)}</td>
                <td>${formatearImporte(item.importe)}</td>
                <td><button type="button" title="delete" id="${item.id}" class="btn bg-olive" onclick="eliminarProducto('${item.id}')" ><i class="fas fa-trash"></i></button></td>
            </tr>
        `);
  });

  showimport.innerText = `Importe total: ${importe_total.toFixed(2)}$`;

  // Enable/disable Crear Venta based on valid imports
  const crearVentaBtn = $("#crearVenta");
  if (productosSeleccionados.length > 0 && !hasInvalidImporte) {
    crearVentaBtn.prop("disabled", false);
  } else {
    crearVentaBtn.prop("disabled", true);
  }

  $("#cantidad").focus().select().val(1);
}

function eliminarProducto(id) {
  const index = productosSeleccionados.findIndex((item) => item.id === id);
  if (index > -1) {
    productosSeleccionados.splice(index, 1);
    actualizarTabla();
  }
}

// Crear venta
$("#crearVenta").on("click", function () {
  load.hidden = false;

  if (productosSeleccionados.length === 0) {
    Swal.fire({
      icon: "error",
      title: "Error",
      text: `No hay productos seleccionados para vender.`,
    });
    load.hidden = true;
    return;
  }

  // Check for invalid imports
  if (hayImportesInvalidos()) {
    load.hidden = true;
    Swal.fire({
      icon: "error",
      title: "Error",
      text: "No se puede crear la venta: hay productos con importe inválido. Elimine y vuelva a agregar los productos afectados.",
    });
    return;
  }

  const descuento = parseInt($("#descuento").val()) || 0;
  const extraInfo = $("#extra_info").val() || "";
  const total = Number(importe_total) || 0;
  const clientName = ($("#client").val() || "").trim();
  const clientPhone = ($("#client_phone").val() || "").trim();
  const paymentMethod = currentPaymentMethod; // Use the selected payment method
  const sellerId = localStorage.getItem("id");

  if (!clientName) {
    load.hidden = true;
    Swal.fire({
      icon: "warning",
      title: "Cliente obligatorio",
      text: "Debes escribir el nombre del cliente para crear la venta.",
    });
    return;
  }

  const payload = {
    discount: descuento,
    extra_info: extraInfo,
    payment_method: paymentMethod,
    seller: sellerId,
    total: total,
    client_name: clientName,
    client_phone: clientPhone,
    sells: productosSeleccionados.map((item) => ({
      shop_product: item.id,
      quantity: item.cantidad,
      extra_info: extraInfo,
    })),
  };

  // Un cliente ya registrado se envia por su id; uno nuevo por nombre/telefono.
  if (selectedClientId) {
    payload.client = selectedClientId;
    delete payload.client_name;
    delete payload.client_phone;
  }

  axios.defaults.headers.common["X-CSRFToken"] = csrfToken;
  axios
    .post("/business-gestion/sell-groups/", payload)
    .then(async (response) => {
      load.hidden = true;

      lastSellGroupId = response.data?.id;
      const comprobanteText = buildComprobanteText({
        saleId: response.data?.id,
        productos: productosSeleccionados,
        clientName,
        paymentMethod,
        discount: descuento,
        extraInfo,
      });

      await mostrarComprobanteConCopia(
        "Venta creada con éxito",
        comprobanteText,
      );

      productosSeleccionados = [];
      $("#productosTable tbody").empty();
      $("#descuento").val("");
      $("#extra_info").val("");
      $("#client").val("").prop("readonly", false);
      $("#client_phone").val("").prop("readonly", false);
      selectedClientId = null;
      $("#client_select").val("").trigger("change.select2");
      // Don't reset payment method - keep it selected
      actualizarTabla();
    })
    .catch((error) => {
      load.hidden = true;
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Error al completar la venta: " + error.message,
      });
    });
});

// Crear pre-venta (solo comprobante local, sin llamada al backend)
$("#crearPreVenta").on("click", async function () {
  if (productosSeleccionados.length === 0) {
    Swal.fire({
      icon: "error",
      title: "Error",
      text: `No hay productos seleccionados para pre-vender.`,
    });
    return;
  }

  if (hayImportesInvalidos()) {
    Swal.fire({
      icon: "error",
      title: "Error",
      text: "No se puede crear la pre-venta: hay productos con importe inválido.",
    });
    return;
  }

  const descuento = parseInt($("#descuento").val()) || 0;
  const extraInfo = $("#extra_info").val() || "";

  const comprobanteText = buildComprobanteText({
    productos: productosSeleccionados,
    discount: descuento,
    extraInfo,
    title: "COMPROBANTE DE PRE-VENTA",
  });

  await mostrarComprobanteConCopia("Pre-venta generada", comprobanteText);
});

$("#comprobanteAlmacen").on("click", async function () {
  if (!lastSellGroupId) {
    Swal.fire({
      icon: "warning",
      title: "Sin venta reciente",
      text: "Completa una venta primero para generar el comprobante para almacén.",
    });
    return;
  }

  const button = this;
  const originalHtml = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando...';

  try {
    axios.defaults.headers.common["X-CSRFToken"] = csrfToken;
    const response = await axios.get(
      `/business-gestion/sell-groups/${lastSellGroupId}/warehouse-report/`,
    );
    const reportText = (response.data?.report || "").trim();
    if (!reportText) {
      throw new Error("El comprobante está vacío");
    }

    const result = await Swal.fire({
      icon: "success",
      title: `Comprobante para almacén de la venta ${lastSellGroupId}`,
      html: `<div id="sale-comprobante" style="text-align:left;max-height:360px;overflow:auto;"><pre style="white-space:pre-wrap;font-family:monospace;margin:0;">${escapeHtml(reportText)}</pre></div>`,
      width: 700,
      showDenyButton: true,
      confirmButtonText: "Copiar comprobante",
      denyButtonText: "Cerrar",
    });

    if (result.isConfirmed) {
      const copied = await copiarComprobante(reportText);
      if (copied) {
        await Swal.fire({
          icon: "success",
          title: "Comprobante copiado",
          text: "El comprobante se copio al portapapeles.",
          showConfirmButton: false,
          timer: 4000,
        });
      } else {
        await Swal.fire({
          icon: "error",
          title: "No se pudo copiar",
          text: "No fue posible copiar el comprobante automaticamente.",
          showConfirmButton: false,
          timer: 4000,
        });
      }
    }
  } catch (error) {
    Swal.fire({
      icon: "error",
      title: "Error generando el comprobante para almacén",
      text:
        "No fue posible generar el comprobante: " +
        (error.response?.data?.detail || error.message),
    });
  } finally {
    button.disabled = false;
    button.innerHTML = originalHtml;
  }
});

// Product change handler - reload specific product info
$("#producto").on("change", function () {
  const id = $(this).val();
  if (id) {
    cargarProductoEspecifico(id);
  } else {
    $("#productoDescripcionExt").text("Existencia: 0");
    $("#productoDescripcionPrec").text("Precio: $0");
    $("#cantidad").val(1);
    especificProducto = null;
    mostrarImagenesProducto(null);
  }
});
