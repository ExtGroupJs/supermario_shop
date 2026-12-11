var load = document.getElementById("load");
const csrfToken = document.cookie
  .split(";")
  .find((c) => c.trim().startsWith("csrftoken="))
  ?.split("=")[1];

let selectedShopId = localStorage.getItem("selectedShopId");
let url = "/business-gestion/shop-products/";
const clientsUrl = "/client-gestion/clients/";

let productosSeleccionados = [];
let importe_total = 0;
let clientesRegistrados = [];
let selectedClientId = null;
let lastSellGroupId = null;
const defaultProductImage = document.getElementById("productImagen")?.src || "";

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
    (acc, item) => acc + Number(item.precio || 0) * Number(item.cantidad || 0),
    0,
  );
  const netTotal = Math.max(grossTotal - Number(discount || 0), 0);
  const dateStr = new Date().toLocaleString("es-VE");

  const productLines = productos
    .map((item, index) => {
      const unitPrice = Number(item.precio || 0);
      const quantity = Number(item.cantidad || 0);
      const subtotal = unitPrice * quantity;
      return [
        `${index + 1}. ${item.producto}`,
        `   Cantidad: ${quantity}`,
        `   Precio: $${unitPrice.toFixed(2)}`,
        `   Subtotal: $${subtotal.toFixed(2)}`,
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

// Cargar productos al inicio
$(document).ready(function () {
  cargarProductos();
  cargarClientes();
});

// Clientes registrados: se ofrecen en un select2 y, al elegir uno, sus datos
// se copian a los campos de nombre/telefono (quedan de solo lectura). Si se
// deja "Nuevo cliente", los campos se habilitan para escribir nombre y numero.
function cargarClientes() {
  const params = { page_size: 1000 };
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
  $("#client_phone").val(cliente.phone || "").prop("readonly", true);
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

      productos.forEach((producto) => {
        if (producto.quantity > 0) {
          $("#producto").append(
            new Option(`${producto.__repr__}`, producto.id, false, false),
          );
        }
      });
      cargarProductoEspecifico($("#producto").val());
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
    return;
  }

  axios
    .get(url + id + "/")
    .then((res) => {
      especificProducto = res.data;
      $("#productoDescripcionExt").text(
        `Existencia: ${especificProducto.quantity}`,
      );
      $("#productoDescripcionPrec").text(
        `Precio: $${especificProducto.sell_price}`,
      );
      mostrarImagenesProducto(especificProducto?.product);

      load.hidden = true;
    })
    .catch((error) => {
      mostrarImagenesProducto(null);
      load.hidden = true;
      console.error("Error al cargar productos:", error);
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

  if (!productoId || cantidad < 1 || cantidad > especificProducto.quantity) {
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
  const precio = especificProducto.sell_price;
  const status = "preventa";
  const importe = especificProducto.sell_price * cantidad;
  const pallet = especificProducto.pallet_label || "";

  if (!existe()) {
    productosSeleccionados.push({
      id: productoId,
      producto,
      pallet,
      cantidad,
      precio,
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

// Actualizar la tabla de productos seleccionados
function actualizarTabla() {
  importe_total = 0;
  const tbody = $("#productosTable tbody");
  const showimport = document.getElementById("impTotal");
  tbody.empty();

  productosSeleccionados.forEach((item) => {
    importe_total += item.importe;
    tbody.append(`
            <tr>
                <td>${item.producto}</td>
                <td>${item.pallet || ""}</td>
                <td>${item.cantidad}</td>
                <td>$${item.precio}</td>
                <td>$${item.importe}</td>
                <td><button type="button" title="delete" id="${item.id}" class="btn bg-olive" onclick="eliminarProducto('${item.id}')" ><i class="fas fa-trash"></i></button></td>
            </tr>
        `);
  });
  showimport.innerText = `Importe total: ${importe_total}$`;
  $("#cantidad").focus().select().val("");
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

  const descuento = parseInt($("#descuento").val()) || 0;
  const extraInfo = $("#extra_info").val() || "";
  const total = Number(importe_total) || 0;
  const clientName = ($("#client").val() || "").trim();
  const clientPhone = ($("#client_phone").val() || "").trim();
  const paymentMethod = $("#payment_method").val();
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

      await mostrarComprobanteConCopia("Venta creada con éxito", comprobanteText);

      productosSeleccionados = [];
      $("#productosTable tbody").empty();
      $("#descuento").val("");
      $("#extra_info").val("");
      $("#client").val("").prop("readonly", false);
      $("#client_phone").val("").prop("readonly", false);
      selectedClientId = null;
      $("#client_select").val("").trigger("change.select2");
      $("#payment_method").val("U"); // Restablecer a USD por defecto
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
