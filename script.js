        // Catálogo de las 10 interfaces del sistema, usado para armar los checkboxes de
        // permisos en el panel admin y para mostrar/ocultar el menú lateral según el perfil.
        const INTERFACES_DISPONIBLES = [
            { id: 'stock', label: 'Vista de Stock' },
            { id: 'produccion', label: 'Producción - Pedidos' },
            { id: 'despacho', label: 'Almacén - Despacho' },
            { id: 'ingresos', label: 'Ingresos' },
            { id: 'salidas', label: 'Salidas Directas' },
            { id: 'transferencias', label: 'Traslado entre Locales' },
            { id: 'recepcion', label: 'Recepción de Traslados' },
            { id: 'agregar', label: 'Gestión Catálogo' },
            { id: 'masivo', label: 'Carga Masiva' },
            { id: 'reportes', label: 'Reportes' }
        ];

        if (!localStorage.getItem('kardexUsuariosPermitidos')) {
            localStorage.setItem('kardexUsuariosPermitidos', JSON.stringify([{ user: 'dtorres', pass: 'dt2026', almacen: '0008', permisos: ['stock', 'produccion', 'despacho', 'ingresos', 'salidas', 'transferencias', 'recepcion', 'agregar', 'masivo', 'reportes'] }]));
        }
        if (!localStorage.getItem('consumosDiariosMaster')) {
            localStorage.setItem('consumosDiariosMaster', JSON.stringify([
                { costosOsis: '020202 - MAQUILA', tipo: 'ECONOMATO', codigoOsis: 'E00000457', producto: 'ETIQ.AUTOAD.118MM X 60MM ASADO DE TIRA S/H', um: 'UND', stockInicial: 5000, stockAlerta: 100, almacen: '0008' },
                { costosOsis: 'PRODUCCION', tipo: 'TUBERIAS', codigoOsis: 'OSIS-001', producto: 'Tubo PVC SAP 1/2', um: 'UND', stockInicial: 100, stockAlerta: 5, almacen: '0008' }
            ]));
        }
        if (!localStorage.getItem('consumosDiariosMovimientos')) {
            localStorage.setItem('consumosDiariosMovimientos', JSON.stringify([]));
        }
        if (!localStorage.getItem('reclasificacionHistorial')) {
            localStorage.setItem('reclasificacionHistorial', JSON.stringify([]));
        }
        if (!localStorage.getItem('kardexPedidosHistorial')) {
            localStorage.setItem('kardexPedidosHistorial', JSON.stringify([]));
        }
        if (!localStorage.getItem('kardexPedidoCorrelativo')) {
            localStorage.setItem('kardexPedidoCorrelativo', '0');
        }

        let filterOnlyAlert = false;
        let solicitudesPendientes = [];
        let colaTraslado = []; // Cola temporal de productos a trasladar
        let reporteActualData = null; // Último reporte generado (para exportar CSV / PDF)
        const direccionesLocales = { "0008": "150141 - AV. YERBATEROS 1420 - SAN LUIS - LIMA", "0001": "150140 - AV. CAMINOS DEL INCA NRO. 3140 - SURCO - LIMA" };
        const nombresAlmacenes = { "0008": "0008 - YERBATEROS", "0001": "0001 - SURCO" };

        document.addEventListener('DOMContentLoaded', () => {
            const today = new Date().toISOString().split('T')[0];
            ['inputIngresoFecha', 'inputSalidaFecha', 'inputTransFecha', 'fecha'].forEach(id => {
                if(document.getElementById(id)) document.getElementById(id).value = today;
            });
            // El sistema siempre exige iniciar sesión al abrir el archivo: no se conserva
            // la sesión anterior entre visitas, aunque el usuario no haya cerrado sesión.
            localStorage.removeItem('isKardexLoggedIn');
            setInterval(() => { if(document.getElementById('liveClock')) document.getElementById('liveClock').innerText = new Date().toLocaleString(); }, 1000);
            renderUsuariosAdmin();
            renderCheckboxesPermisos('permisosNuevoUsuario');
        });

        function toggleLoginForm(formType) {
            if(formType === 'admin') {
                document.getElementById('cardStandardLogin').style.display = 'none';
                document.getElementById('cardAdminLogin').style.display = 'block';
            } else {
                document.getElementById('cardStandardLogin').style.display = 'block';
                document.getElementById('cardAdminLogin').style.display = 'none';
                document.getElementById('adminError').style.display = 'none';
            }
        }

        function intentarLogin() {
            const userIn = document.getElementById('loginUser').value.trim();
            const passIn = document.getElementById('loginPass').value;
            const listaUsuarios = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos'));
            const cuentaValida = listaUsuarios.find(u => u.user === userIn && u.pass === passIn);

            if (cuentaValida) {
                // El almacén y las interfaces disponibles se determinan por el perfil del usuario,
                // no por una elección libre en el login: solo el administrador puede modificarlos.
                const permisosCuenta = cuentaValida.permisos && cuentaValida.permisos.length > 0
                    ? cuentaValida.permisos
                    : INTERFACES_DISPONIBLES.map(i => i.id);

                document.getElementById('loginError').style.display = 'none';
                localStorage.setItem('isKardexLoggedIn', 'true');
                localStorage.setItem('kardexCurrentUser', userIn);
                localStorage.setItem('activeWarehouse', cuentaValida.almacen);
                localStorage.setItem('kardexCurrentUserPermisos', JSON.stringify(permisosCuenta));
                ejecutarEntradaSistema(cuentaValida.almacen);
            } else {
                document.getElementById('loginError').style.display = 'block';
            }
        }

        function validarAdmin() {
            const admU = document.getElementById('adminUser').value;
            const admP = document.getElementById('adminPass').value;
            if(admU === 'admin' && admP === 'admin2026') {
                document.getElementById('adminError').style.display = 'none';
                document.getElementById('adminAuthFields').style.display = 'none';
                document.getElementById('adminDashboardFields').style.display = 'block';
            } else {
                document.getElementById('adminError').style.display = 'block';
            }
        }

        // Lee del DOM el catálogo de interfaces y dibuja un checkbox por cada una.
        // "seleccionados" es un array de ids ya marcados (si no se pasa, se marcan todas por defecto).
        function renderCheckboxesPermisos(containerId, seleccionados) {
            const cont = document.getElementById(containerId);
            if (!cont) return;
            const activos = seleccionados || INTERFACES_DISPONIBLES.map(i => i.id);
            cont.innerHTML = INTERFACES_DISPONIBLES.map(i => `
                <label style="display:flex; align-items:center; gap:6px; font-size:12px; padding:3px 0; cursor:pointer;">
                    <input type="checkbox" value="${i.id}" ${activos.includes(i.id) ? 'checked' : ''}> ${i.label}
                </label>
            `).join('');
        }

        function leerCheckboxesPermisos(containerId) {
            const cont = document.getElementById(containerId);
            if (!cont) return [];
            return Array.from(cont.querySelectorAll('input[type=checkbox]:checked')).map(c => c.value);
        }

        function crearUsuarioAdmin() {
            const u = document.getElementById('newUsername').value.trim();
            const p = document.getElementById('newUserPassword').value;
            const w = document.getElementById('newUserWarehouse').value;
            if(!u || !p) return alert('Complete los campos');
            let lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos'));
            if(lista.some(user => user.user === u)) return alert('El usuario ya existe');

            const permisos = leerCheckboxesPermisos('permisosNuevoUsuario');
            if (permisos.length === 0) return alert('Seleccione al menos una interfaz para el nuevo usuario.');

            lista.push({ user: u, pass: p, almacen: w, permisos: permisos });
            localStorage.setItem('kardexUsuariosPermitidos', JSON.stringify(lista));
            document.getElementById('newUsername').value = '';
            document.getElementById('newUserPassword').value = '';
            renderCheckboxesPermisos('permisosNuevoUsuario');
            renderUsuariosAdmin();
        }

        function renderUsuariosAdmin() {
            const listEl = document.getElementById('listaUsuariosAdmin');
            if(!listEl) return;
            const lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos')) || [];
            listEl.innerHTML = lista.map(u => `
                <div style="padding:6px 8px; font-size:12px; border-bottom:1px solid #EEE; display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span>👤 <strong>${u.user}</strong> - Almacén: ${u.almacen} <br><span style="color:#718096;">${(u.permisos && u.permisos.length ? u.permisos.length : INTERFACES_DISPONIBLES.length)} interfaz(es) habilitada(s)</span></span>
                    <span>
                        <button type="button" class="btn btn-secondary" style="padding:3px 8px; font-size:11px;" onclick="cambiarPasswordUsuario('${u.user}')"><i class="fa-solid fa-key"></i></button>
                        <button type="button" class="btn btn-warning" style="padding:3px 8px; font-size:11px;" onclick="abrirModalAcceso('${u.user}')"><i class="fa-solid fa-sliders"></i> Acceso</button>
                        <button type="button" class="btn btn-danger" style="padding:3px 8px; font-size:11px;" onclick="eliminarUsuarioAdmin('${u.user}')"><i class="fa-solid fa-trash"></i></button>
                    </span>
                </div>
            `).join('');
        }

        // Elimina por completo un perfil de usuario. Se conserva siempre al menos una cuenta
        // habilitada para evitar que el sistema quede sin ningún acceso posible.
        function eliminarUsuarioAdmin(username) {
            let lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos')) || [];
            if (lista.length <= 1) return alert('No puedes eliminar el único usuario habilitado en el sistema.');
            if (!confirm(`¿Eliminar el perfil "${username}"? Esta acción no se puede deshacer.`)) return;
            lista = lista.filter(u => u.user !== username);
            localStorage.setItem('kardexUsuariosPermitidos', JSON.stringify(lista));
            renderUsuariosAdmin();
        }

        // --- EDICIÓN DE ACCESO (ALMACÉN + PERMISOS POR INTERFAZ) DE UN USUARIO EXISTENTE ---
        let usuarioEnEdicionAcceso = null;

        function abrirModalAcceso(username) {
            const lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos')) || [];
            const u = lista.find(x => x.user === username);
            if (!u) return alert('Usuario no encontrado.');

            usuarioEnEdicionAcceso = username;
            document.getElementById('modalAccesoUser').innerText = username;
            document.getElementById('modalAccesoAlmacen').value = u.almacen;
            renderCheckboxesPermisos('permisosEditarUsuario', u.permisos);
            document.getElementById('modalAccesoOverlay').style.display = 'flex';
        }

        function cerrarModalAcceso() {
            usuarioEnEdicionAcceso = null;
            document.getElementById('modalAccesoOverlay').style.display = 'none';
        }

        function guardarAccesoUsuario() {
            if (!usuarioEnEdicionAcceso) return;
            const permisos = leerCheckboxesPermisos('permisosEditarUsuario');
            if (permisos.length === 0) return alert('El usuario debe conservar acceso a al menos una interfaz.');

            const nuevoAlmacen = document.getElementById('modalAccesoAlmacen').value;
            let lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos')) || [];
            const idx = lista.findIndex(x => x.user === usuarioEnEdicionAcceso);
            if (idx === -1) return alert('Usuario no encontrado.');

            lista[idx].almacen = nuevoAlmacen;
            lista[idx].permisos = permisos;
            localStorage.setItem('kardexUsuariosPermitidos', JSON.stringify(lista));

            alert(`Acceso actualizado para "${usuarioEnEdicionAcceso}". Los cambios se aplicarán la próxima vez que ese usuario inicie sesión.`);
            cerrarModalAcceso();
            renderUsuariosAdmin();
        }

        // Permite a un administrador cambiar la contraseña de cualquier perfil habilitado.
        function cambiarPasswordUsuario(username) {
            const nueva = prompt(`Nueva contraseña para el usuario "${username}" (mínimo 4 caracteres):`);
            if (nueva === null) return;
            if (nueva.trim().length < 4) return alert('La contraseña debe tener al menos 4 caracteres.');

            let lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos')) || [];
            const idx = lista.findIndex(u => u.user === username);
            if (idx === -1) return alert('Usuario no encontrado.');

            lista[idx].pass = nueva.trim();
            localStorage.setItem('kardexUsuariosPermitidos', JSON.stringify(lista));
            alert(`Contraseña actualizada correctamente para "${username}".`);
        }

        function cerrarAdminPanel() {
            document.getElementById('adminUser').value = '';
            document.getElementById('adminPass').value = '';
            document.getElementById('adminAuthFields').style.display = 'block';
            document.getElementById('adminDashboardFields').style.display = 'none';
            toggleLoginForm('standard');
        }

        function ejecutarEntradaSistema(wh) {
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('appContainer').style.display = 'flex';
            document.getElementById('headerAlmacenSelect').value = wh;
            // El almacén queda fijo según el perfil: solo el administrador puede reasignarlo.
            document.getElementById('headerAlmacenSelect').disabled = true;
            aplicarPermisosInterfaz();
            renderAll();
            renderHistorialReclasificaciones();
        }

        function cerrarSesion() { localStorage.removeItem('isKardexLoggedIn'); localStorage.removeItem('kardexCurrentUserPermisos'); location.reload(); }
        function actualizarAlmacenActivo(val) { localStorage.setItem('activeWarehouse', val); renderAll(); }
        function changeSystemTheme(theme) { document.documentElement.setAttribute('data-theme', theme); }

        // Oculta del menú lateral toda interfaz que el perfil actual no tenga habilitada,
        // y si la pestaña activa no está permitida, salta a la primera que sí lo esté.
        function aplicarPermisosInterfaz() {
            const permisos = JSON.parse(localStorage.getItem('kardexCurrentUserPermisos')) || INTERFACES_DISPONIBLES.map(i => i.id);
            document.querySelectorAll('.sidebar-menu .menu-item[onclick^="switchTab"]').forEach(item => {
                const match = item.getAttribute('onclick').match(/switchTab\('([a-z]+)'\)/);
                if (!match) return;
                const tabId = match[1];
                const li = item.closest('li');
                if (!li) return;
                // "Mi Perfil" es una función de la cuenta, no una interfaz operativa,
                // así que todo usuario la ve sin importar sus permisos asignados.
                li.style.display = (tabId === 'perfil' || permisos.includes(tabId)) ? '' : 'none';
            });

            const activo = document.querySelector('.content-body.active');
            const activoId = activo ? activo.id.replace('tab-', '') : null;
            if (permisos.length > 0 && (!activoId || !permisos.includes(activoId))) {
                switchTab(permisos[0]);
            }
        }
        function getMaster() { return JSON.parse(localStorage.getItem('consumosDiariosMaster')) || []; }
        function getMovs() { return JSON.parse(localStorage.getItem('consumosDiariosMovimientos')) || []; }
        function saveMaster(d) { localStorage.setItem('consumosDiariosMaster', JSON.stringify(d)); }
        function saveMovs(d) { localStorage.setItem('consumosDiariosMovimientos', JSON.stringify(d)); }

        function calculateStockDataByWarehouse(whSelect) {
            const master = getMaster(); const movs = getMovs();
            return master.map(p => {
                const totalIngresos = movs.filter(m => m.codigoOsis === p.codigoOsis && m.tipoMov === 'INGRESO' && (m.almacen || '0008') === whSelect).reduce((sum, m) => sum + parseFloat(m.cantidad || 0), 0);
                const totalSalidas = movs.filter(m => m.codigoOsis === p.codigoOsis && m.tipoMov === 'SALIDA' && (m.almacen || '0008') === whSelect).reduce((sum, m) => sum + parseFloat(m.cantidad || 0), 0);
                const initStock = (p.almacen || '0008') === whSelect ? parseFloat(p.stockInicial || 0) : 0;
                const stockFinal = initStock + totalIngresos - totalSalidas;
                return { ...p, ingreso: totalIngresos, consumo: totalSalidas, final: stockFinal };
            });
        }

        function renderAll() {
            if (document.getElementById('appContainer').style.display === 'none') return;
            const perfilUserEl = document.getElementById('perfilUsuarioActual');
            if (perfilUserEl) perfilUserEl.innerText = localStorage.getItem('kardexCurrentUser') || '-';
            const almacenActivo = document.getElementById('headerAlmacenSelect').value;
            const stockData = calculateStockDataByWarehouse(almacenActivo);
            const searchQuery = document.getElementById('searchStockInput').value.toLowerCase().trim();
            
            // 1. Render de Tabla General de Stocks
            const tbodyStock = document.getElementById('stockTableBody');
            if (tbodyStock) {
                tbodyStock.innerHTML = ''; let totalStock = 0;
                const filteredData = stockData.filter(p => {
                    const matchesSearch = p.producto.toLowerCase().includes(searchQuery) || p.codigoOsis.toLowerCase().includes(searchQuery);
                    const matchesAlert = !filterOnlyAlert || (p.final <= p.stockAlerta);
                    return matchesSearch && matchesAlert;
                });
                filteredData.forEach(p => {
                    totalStock += p.final;
                    tbodyStock.innerHTML += `<tr><td>${almacenActivo}</td><td>${p.costosOsis}</td><td>${p.tipo}</td><td><strong>${p.codigoOsis}</strong></td><td>${p.producto}</td><td>${p.um}</td><td>${p.stockInicial}</td><td style="color:green;">+${p.ingreso}</td><td style="color:red;">-${p.consumo}</td><td><strong>${p.final}</strong></td><td>${p.stockAlerta}</td><td><span class="badge ${p.final <= p.stockAlerta ? 'badge-bajo' : 'badge-optimo'}">${p.final <= p.stockAlerta ? 'BAJO':'OK'}</span></td></tr>`;
                });
                document.getElementById('metricTotalStock').innerText = totalStock;
                document.getElementById('metricAlertCount').innerText = stockData.filter(p => p.final <= p.stockAlerta).length;
                document.getElementById('metricTotalSkus').innerText = stockData.length;
            }

            // 2. Render de Historial de Movimientos Cruzados en Inicio
            const tbodyMovimientos = document.getElementById('historialMovimientosBody');
            if (tbodyMovimientos) {
                tbodyMovimientos.innerHTML = '';
                const movimientos = getMovs().filter(m => (m.almacen || '0008') === almacenActivo);
                if (movimientos.length === 0) {
                    tbodyMovimientos.innerHTML = `<tr><td colspan="5" style="text-align:center; color:gray;">Ningún movimiento registrado.</td></tr>`;
                } else {
                    movimientos.slice().reverse().forEach(m => {
                        const esIngreso = m.tipoMov === 'INGRESO';
                        tbodyMovimientos.innerHTML += `<tr><td>${m.fecha}</td><td><span class="badge ${esIngreso ? 'badge-optimo' : 'badge-bajo'}">${m.tipoMov}</span></td><td><strong>${m.codigoOsis}</strong></td><td>${m.producto}</td><td style="font-weight:bold; color:${esIngreso ? 'green':'red'};">${esIngreso ? '+':'-'}${m.cantidad}</td></tr>`;
                    });
                }
            }

            // 3. Render de Historial de Ingresos en su Vista Correspondiente
            const tbodyHistIngresos = document.getElementById('historialIngresosBody');
            if (tbodyHistIngresos) {
                tbodyHistIngresos.innerHTML = '';
                const ingresos = getMovs().filter(m => m.tipoMov === 'INGRESO' && (m.almacen || '0008') === almacenActivo);
                if (ingresos.length === 0) {
                    tbodyHistIngresos.innerHTML = `<tr><td colspan="5" style="text-align:center; color:gray;">No se han registrado ingresos en este almacén.</td></tr>`;
                } else {
                    ingresos.slice().reverse().forEach(ing => {
                        tbodyHistIngresos.innerHTML += `<tr><td>${ing.fecha}</td><td><strong>${ing.codigoOsis}</strong></td><td>${ing.producto}</td><td style="color:green; font-weight:bold;">+${ing.cantidad}</td><td><span class="badge badge-optimo">COMPLETADO</span></td></tr>`;
                    });
                }
            }

            // 4. Render de Historial de Salidas en su Vista Correspondiente
            const tbodyHistSalidas = document.getElementById('historialSalidasBody');
            if (tbodyHistSalidas) {
                tbodyHistSalidas.innerHTML = '';
                const salidas = getMovs().filter(m => m.tipoMov === 'SALIDA' && (m.almacen || '0008') === almacenActivo);
                if (salidas.length === 0) {
                    tbodyHistSalidas.innerHTML = `<tr><td colspan="5" style="text-align:center; color:gray;">No se han registrado salidas en este almacén.</td></tr>`;
                } else {
                    salidas.slice().reverse().forEach(sal => {
                        tbodyHistSalidas.innerHTML += `<tr><td>${sal.fecha}</td><td><strong>${sal.codigoOsis}</strong></td><td>${sal.producto}</td><td style="color:red; font-weight:bold;">-${sal.cantidad}</td><td><span class="badge badge-bajo">PROCESADO</span></td></tr>`;
                    });
                }
            }

            // 5. Render de Cola del Pedido Actual en Producción (sin emitir aún)
            renderColaPedido();

            // 6. Render de Catálogo en la Vista de Gestión
            const catalogListBody = document.getElementById('catalogListBody');
            if (catalogListBody) {
                catalogListBody.innerHTML = getMaster().map(p => `<tr><td><strong>${p.codigoOsis}</strong></td><td>${p.producto}</td><td><button class="btn btn-danger" style="padding:4px 8px; font-size:11px;" onclick="eliminarDelCatalogo('${p.codigoOsis}')">Eliminar</button></td></tr>`).join('');
            }

            // 7. Render de Cola de Traslados Activa
            renderColaTraslado();

            // 8. Render de Recepción de Traslados (pendientes y confirmados) del almacén activo
            renderRecepcionTraslados();

            // 9. Render de Pedidos de Producción (historial en Producción, pendientes e historial de consumos en Almacén)
            renderHistorialPedidos();
            renderPedidosDespacho();
        }

        function toggleFilterAlert() {
            filterOnlyAlert = !filterOnlyAlert;
            const btn = document.getElementById('btnFilterAlert');
            if(filterOnlyAlert) { btn.style.backgroundColor = 'var(--accent-color)'; btn.style.color = 'white'; }
            else { btn.style.backgroundColor = '#FFF'; btn.style.color = 'var(--text-principal)'; }
            renderAll();
        }

        // --- SISTEMA CORREGIDO DE AUTOCOMPLETADO MULTICONTEXTO ---
        function handleAutocomplete(inputElement, context) {
            const text = inputElement.value.toLowerCase().trim();
            const container = document.getElementById(`autocomplete-${context}`);
            const whOrig = document.getElementById('inputTransWhOrigen') ? document.getElementById('inputTransWhOrigen').value : '0008';
            
            if (!text) { container.style.display = 'none'; return; }

            const master = getMaster();
            const stocks = calculateStockDataByWarehouse(whOrig);
            
            let matches = [];
            if (context === 'maestroSolicitud') {
                matches = master.filter(p => p.producto.toLowerCase().includes(text) || p.codigoOsis.toLowerCase().includes(text));
            } else {
                matches = stocks.filter(p => p.producto.toLowerCase().includes(text) || p.codigoOsis.toLowerCase().includes(text));
            }
            
            container.innerHTML = '';
            if (matches.length === 0) { container.style.display = 'none'; return; }
            container.style.display = 'block';

            matches.slice(0, 5).forEach(p => {
                const div = document.createElement('div');
                div.className = 'autocomplete-item';
                
                if (context === 'maestroSolicitud') {
                    div.innerHTML = `<strong>${p.codigoOsis}</strong> - ${p.producto} [${p.um}]`;
                    div.onclick = () => {
                        inputElement.value = p.producto;
                        document.getElementById('codigo').value = p.codigoOsis;
                        document.getElementById('productoSeleccionadoDesc').value = p.producto;
                        document.getElementById('umMuestra').value = p.um;
                        container.style.display = 'none';
                    };
                } else {
                    div.innerHTML = `<strong>${p.codigoOsis}</strong> - ${p.producto} (Disp: ${p.final})`;
                    div.onclick = () => {
                        inputElement.value = p.codigoOsis;
                        container.style.display = 'none';
                        if (context === 'transProducto') actualizarPrevisualizacionTraslado(p);
                    };
                }
                container.appendChild(div);
            });
        }

        // --- SOLICITUD DE PRODUCCIÓN ---
        function agregarFilaDesdeMaestro() {
            const cod = document.getElementById('codigo').value;
            const nom = document.getElementById('productoSeleccionadoDesc').value;
            const um = document.getElementById('umMuestra').value;
            const cant = parseFloat(document.getElementById('cantidad').value || 0);

            if (!cod || !nom || cant <= 0) {
                return alert('Por favor, busque un producto y coloque una cantidad válida mayor a cero.');
            }

            solicitudesPendientes.push({
                producto: nom,
                codigoOsis: cod,
                um: um,
                cantidadSolicitud: cant
            });

            document.getElementById('productoSearchInput').value = '';
            document.getElementById('codigo').value = '';
            document.getElementById('productoSeleccionadoDesc').value = '';
            document.getElementById('umMuestra').value = '';
            document.getElementById('cantidad').value = '';

            renderAll();
        }

        function removerDeColaPedido(index) {
            solicitudesPendientes.splice(index, 1);
            renderAll();
        }

        function renderColaPedido() {
            const tbody = document.getElementById('colaPedidoBody');
            if (!tbody) return;
            if (solicitudesPendientes.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:gray;">Agregue productos para armar el pedido.</td></tr>`;
                return;
            }
            tbody.innerHTML = solicitudesPendientes.map((sol, index) => `
                <tr>
                    <td><strong>${sol.codigoOsis}</strong></td>
                    <td>${sol.producto}</td>
                    <td>${sol.cantidadSolicitud} ${sol.um}</td>
                    <td style="text-align:center;"><button class="btn btn-danger" style="padding:4px 8px; font-size:11px;" onclick="removerDeColaPedido(${index})">Quitar</button></td>
                </tr>
            `).join('');
        }

        function procesarTextoPegadoMasivo() {
            const txt = document.getElementById('csvTextAreaInput').value.trim();
            if(!txt) return alert('Pegue filas de Excel primero');
            const lines = txt.split('\n');

            lines.forEach(line => {
                const cells = line.split('\t');
                if(cells.length >= 6) {
                    solicitudesPendientes.push({
                        producto: cells[3].trim(),
                        codigoOsis: cells[2].trim(),
                        um: cells[4].trim(),
                        cantidadSolicitud: parseFloat(cells[5]) || 0
                    });
                }
            });
            document.getElementById('csvTextAreaInput').value = '';
            renderAll();
        }

        // --- SISTEMA DE PEDIDOS DE PRODUCCIÓN (CORRELATIVO, IMPRESIÓN Y CORREO) ---
        function getPedidosHistorial() { return JSON.parse(localStorage.getItem('kardexPedidosHistorial')) || []; }
        function savePedidosHistorial(d) { localStorage.setItem('kardexPedidosHistorial', JSON.stringify(d)); }

        function generarNumeroPedido() {
            let correlativo = parseInt(localStorage.getItem('kardexPedidoCorrelativo') || '0') + 1;
            localStorage.setItem('kardexPedidoCorrelativo', String(correlativo));
            return 'P' + String(correlativo).padStart(6, '0');
        }

        function formatFechaDDMMYYYY(fechaISO) {
            if (!fechaISO) return '-';
            const [y, m, d] = fechaISO.split('-');
            return `${d}/${m}/${y}`;
        }

        // Convierte la cola actual (armada por Producción) en un pedido formal con número
        // correlativo (P000001, P000002...), lo guarda en el historial en estado PENDIENTE
        // y abre automáticamente la vista de impresión para entregarlo o enviarlo por correo.
        function generarPedidoProduccion() {
            if (solicitudesPendientes.length === 0) return alert('No hay productos en la cola del pedido.');

            const fechaVal = document.getElementById('fecha').value || new Date().toISOString().split('T')[0];
            const areaVal = document.getElementById('area').value || 'Producción';
            const responsable = localStorage.getItem('kardexCurrentUser') || 'dtorres';

            const nuevoPedido = {
                id: 'PED-' + Date.now(),
                numeroPedido: generarNumeroPedido(),
                fecha: fechaVal,
                area: areaVal,
                items: solicitudesPendientes.map(s => ({ ...s })),
                responsable: responsable,
                estado: 'PENDIENTE',
                fechaDespacho: null,
                despachadoPor: null,
                itemsDespachados: null
            };

            const historial = getPedidosHistorial();
            historial.unshift(nuevoPedido);
            savePedidosHistorial(historial);

            solicitudesPendientes = [];
            renderAll();
            imprimirPedidoEstructura(nuevoPedido);
            alert(`¡Pedido ${nuevoPedido.numeroPedido} generado! Ya está disponible para que Almacén lo despache.`);
        }

        function descargarPedidoPorId(id) {
            const guia = getPedidosHistorial().find(p => p.id === id);
            if (guia) imprimirPedidoEstructura(guia);
        }

        function imprimirPedidoEstructura(data) {
            document.getElementById('pedidoPdfNumero').innerText = `N° ${data.numeroPedido}`;
            document.getElementById('pedidoPdfFecha').innerText = formatFechaDDMMYYYY(data.fecha);
            document.getElementById('pedidoPdfArea').innerText = data.area;
            document.getElementById('pedidoPdfResponsable').innerText = data.responsable;
            document.getElementById('pedidoPdfEstado').innerText = data.estado === 'PENDIENTE' ? 'PENDIENTE DE DESPACHO' : `DESPACHADO (${formatFechaDDMMYYYY(data.fechaDespacho)})`;
            document.getElementById('pedidoPdfDocRef').innerText = `KARDEX-PED-${data.fecha.replace(/-/g, '')}`;

            const items = data.itemsDespachados || data.items || [];
            const tbody = document.getElementById('pedidoPdfTableBody');
            let total = 0;
            tbody.innerHTML = items.map((item, index) => {
                total += parseFloat(item.cantidadSolicitud) || 0;
                return `
                    <tr>
                        <td style="text-align:center;">${index + 1}</td>
                        <td>${item.codigoOsis}</td>
                        <td>${item.producto.toUpperCase()}</td>
                        <td style="text-align:center; font-weight:bold;">${item.cantidadSolicitud}</td>
                        <td style="text-align:center;">${item.um}</td>
                    </tr>
                `;
            }).join('');
            document.getElementById('pedidoPdfTableFoot').innerHTML = `
                <tr>
                    <td colspan="3" style="text-align:right; font-weight:bold;">TOTAL CANTIDAD DE PRODUCTOS:</td>
                    <td style="text-align:center; font-weight:bold;">${total}</td>
                    <td></td>
                </tr>
            `;

            const element = document.getElementById('pedidoPdfDocument');
            const opt = { margin: 0.1, filename: `Solicitud_Materiales_${data.numeroPedido}.pdf`, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' } };
            html2pdf().set(opt).from(element).save();
        }

        // Abre el cliente de correo del usuario con un mensaje predeterminado listo para enviar.
        function enviarCorreoPedido(id) {
            const guia = getPedidosHistorial().find(p => p.id === id);
            if (!guia) return alert('Pedido no encontrado.');

            const hoy = new Date();
            const manana = new Date();
            manana.setDate(hoy.getDate() + 1);
            const fmt = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

            const asunto = `Solicitud de Materiales N° ${guia.numeroPedido}`;
            const cuerpo = `Se envía la Solicitud de Materiales N.° ${guia.numeroPedido}, de fecha ${fmt(hoy)} para la producción correspondiente al día ${fmt(manana)}.\nSaludos cordiales.`;

            window.location.href = `mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
        }

        // Elimina un pedido del historial. Si ya había sido DESPACHADO, revierte el consumo
        // de stock registrado en el almacén activo para que el kardex quede cuadrado.
        function eliminarPedidoHistorial(id) {
            const historial = getPedidosHistorial();
            const pedido = historial.find(p => p.id === id);
            if (!pedido) return;

            const mensaje = pedido.estado === 'DESPACHADO'
                ? `¿Eliminar el pedido ${pedido.numeroPedido}? Esto revertirá el consumo de stock ya despachado para esta solicitud. Esta acción no se puede deshacer.`
                : `¿Eliminar el pedido ${pedido.numeroPedido}? Aún no ha sido despachado por Almacén.`;
            if (!confirm(mensaje)) return;

            let movs = getMovs();
            movs = movs.filter(m => !(typeof m.idOculta === 'string' && m.idOculta.startsWith(`PED-OUT-${id}-`)));
            saveMovs(movs);

            const nuevoHistorial = historial.filter(p => p.id !== id);
            savePedidosHistorial(nuevoHistorial);

            renderAll();
            alert('Pedido eliminado y stock revertido correctamente.');
        }

        function renderHistorialPedidos() {
            const tbody = document.getElementById('historialPedidosBody');
            if (!tbody) return;
            const historial = getPedidosHistorial();
            if (historial.length === 0) {
                tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:gray;">Ningún pedido de producción emitido aún.</td></tr>`;
                return;
            }
            tbody.innerHTML = historial.map(p => {
                const estadoBadge = p.estado === 'PENDIENTE'
                    ? `<span class="badge badge-bajo"><i class="fa-solid fa-hourglass-half"></i> PENDIENTE</span>`
                    : `<span class="badge badge-optimo"><i class="fa-solid fa-check"></i> DESPACHADO</span>`;
                return `
                    <tr>
                        <td>${p.fecha}</td>
                        <td><strong>${p.numeroPedido}</strong></td>
                        <td>${p.area}</td>
                        <td><strong>${p.items.length} Productos</strong></td>
                        <td>${p.responsable}</td>
                        <td>${estadoBadge}</td>
                        <td style="text-align:center;">
                            <button class="btn btn-info" style="padding:4px 8px; font-size:11px;" onclick="descargarPedidoPorId('${p.id}')"><i class="fa-solid fa-file-pdf"></i></button>
                            <button class="btn btn-warning" style="padding:4px 8px; font-size:11px; margin-left:4px;" onclick="enviarCorreoPedido('${p.id}')"><i class="fa-solid fa-envelope"></i></button>
                            <button class="btn btn-danger" style="padding:4px 8px; font-size:11px; margin-left:4px;" onclick="eliminarPedidoHistorial('${p.id}')"><i class="fa-solid fa-trash"></i></button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        // --- ALMACÉN: DESPACHO DE PEDIDOS DE PRODUCCIÓN ---
        let idPedidoEnEdicionDespacho = null;

        function abrirModalDespacho(id) {
            const pedido = getPedidosHistorial().find(p => p.id === id);
            if (!pedido) return alert('Pedido no encontrado.');
            if (pedido.estado === 'DESPACHADO') return alert('Este pedido ya fue despachado anteriormente.');

            idPedidoEnEdicionDespacho = id;
            document.getElementById('modalDespachoPedidoNum').innerText = pedido.numeroPedido;

            const activeWh = document.getElementById('headerAlmacenSelect').value;
            const stockData = calculateStockDataByWarehouse(activeWh);
            const tbody = document.getElementById('modalDespachoBody');
            tbody.innerHTML = pedido.items.map((item, idx) => {
                const stockItem = stockData.find(p => p.codigoOsis === item.codigoOsis);
                const disponible = stockItem ? stockItem.final : 0;
                return `
                    <tr>
                        <td><strong>${item.codigoOsis}</strong></td>
                        <td>${item.producto}</td>
                        <td>${item.cantidadSolicitud}</td>
                        <td>${item.um}</td>
                        <td>
                            <input type="number" min="0" step="any" value="${item.cantidadSolicitud}" style="width:90px; padding:5px;" data-idx="${idx}" class="modalDespachoCantInput">
                            <div style="font-size:10px; color:var(--text-mutado);">Disp: ${disponible}</div>
                        </td>
                    </tr>
                `;
            }).join('');

            document.getElementById('modalDespachoOverlay').style.display = 'flex';
        }

        function cerrarModalDespacho() {
            idPedidoEnEdicionDespacho = null;
            document.getElementById('modalDespachoOverlay').style.display = 'none';
        }

        function confirmarDespachoModal() {
            const id = idPedidoEnEdicionDespacho;
            if (!id) return;
            const historial = getPedidosHistorial();
            const pedido = historial.find(p => p.id === id);
            if (!pedido) return alert('Pedido no encontrado.');

            const activeWh = document.getElementById('headerAlmacenSelect').value;
            const stockData = calculateStockDataByWarehouse(activeWh);
            const inputs = document.querySelectorAll('.modalDespachoCantInput');
            const itemsDespachados = [];

            for (const input of inputs) {
                const idx = parseInt(input.getAttribute('data-idx'));
                const original = pedido.items[idx];
                const cantEntregada = parseFloat(input.value);
                if (isNaN(cantEntregada) || cantEntregada < 0) return alert('Hay cantidades inválidas. Revise los valores ingresados.');

                const stockItem = stockData.find(p => p.codigoOsis === original.codigoOsis);
                if (cantEntregada > (stockItem ? stockItem.final : 0)) {
                    return alert(`Stock insuficiente para: ${original.producto}. Disponible: ${stockItem ? stockItem.final : 0}`);
                }
                itemsDespachados.push({ ...original, cantidadSolicitud: cantEntregada });
            }

            const responsableDespacho = localStorage.getItem('kardexCurrentUser') || 'dtorres';
            const fechaHoy = new Date().toISOString().split('T')[0];

            const movs = getMovs();
            itemsDespachados.forEach(item => {
                if (item.cantidadSolicitud <= 0) return;
                movs.push({
                    idOculta: `PED-OUT-${id}-${item.codigoOsis}`,
                    tipoMov: 'SALIDA',
                    codigoOsis: item.codigoOsis,
                    producto: `[PEDIDO PRODUCCIÓN N° ${pedido.numeroPedido} - Área: ${pedido.area}] ${item.producto}`,
                    cantidad: item.cantidadSolicitud,
                    fecha: fechaHoy,
                    almacen: activeWh,
                    numeroPedido: pedido.numeroPedido
                });
            });
            saveMovs(movs);

            pedido.estado = 'DESPACHADO';
            pedido.fechaDespacho = fechaHoy;
            pedido.despachadoPor = responsableDespacho;
            pedido.itemsDespachados = itemsDespachados;
            savePedidosHistorial(historial);

            cerrarModalDespacho();
            renderAll();
            alert(`¡Despacho del pedido ${pedido.numeroPedido} confirmado! El stock fue descontado del almacén activo.`);
        }

        function renderPedidosDespacho() {
            const bodyPend = document.getElementById('pedidosPendientesDespachoBody');
            const bodyHist = document.getElementById('bodyHistorial');
            if (!bodyPend && !bodyHist) return;

            const historial = getPedidosHistorial();

            if (bodyPend) {
                const pendientes = historial.filter(p => p.estado === 'PENDIENTE');
                bodyPend.innerHTML = pendientes.length === 0
                    ? `<tr><td colspan="6" style="text-align:center; color:gray;">No hay pedidos pendientes de despacho.</td></tr>`
                    : pendientes.map(p => `
                        <tr>
                            <td>${p.fecha}</td>
                            <td><strong>${p.numeroPedido}</strong></td>
                            <td>${p.area}</td>
                            <td><strong>${p.items.length} Productos</strong></td>
                            <td>${p.responsable}</td>
                            <td style="text-align:center;">
                                <button class="btn btn-success" style="padding:4px 10px; font-size:11px;" onclick="abrirModalDespacho('${p.id}')"><i class="fa-solid fa-check"></i> Confirmar Despacho</button>
                                <button class="btn btn-info" style="padding:4px 10px; font-size:11px; margin-left:4px;" onclick="descargarPedidoPorId('${p.id}')"><i class="fa-solid fa-file-pdf"></i></button>
                            </td>
                        </tr>
                    `).join('');
            }

            if (bodyHist) {
                const despachados = historial.filter(p => p.estado === 'DESPACHADO');
                const filas = [];
                despachados.forEach(p => {
                    (p.itemsDespachados || p.items).forEach(item => {
                        filas.push(`<tr><td>${p.fechaDespacho}</td><td><strong>${p.numeroPedido}</strong></td><td>${p.area}</td><td><strong>${item.codigoOsis}</strong></td><td>${item.producto}</td><td>${item.cantidadSolicitud}</td></tr>`);
                    });
                });
                bodyHist.innerHTML = filas.length === 0
                    ? `<tr><td colspan="6" style="text-align:center; color:gray;">No se han registrado consumos aún.</td></tr>`
                    : filas.reverse().join('');
            }
        }

        function addIngresoHandler(event) {
            event.preventDefault();
            const cod = document.getElementById('inputIngresoSearch').value.trim();
            const cant = parseFloat(document.getElementById('inputIngresoCant').value);
            const fe = document.getElementById('inputIngresoFecha').value;
            const activeWh = document.getElementById('headerAlmacenSelect').value;

            const master = getMaster();
            const item = master.find(p => p.codigoOsis === cod);
            if (!item) return alert('Producto no registrado en catálogo.');

            const movs = getMovs();
            movs.push({
                idOculta: 'ING-' + Date.now(),
                tipoMov: 'INGRESO',
                codigoOsis: cod,
                producto: item.producto,
                cantidad: cant,
                fecha: fe,
                almacen: activeWh
            });
            saveMovs(movs);
            document.getElementById('formIngreso').reset();
            renderAll();
            alert('Ingreso registrado con éxito.');
        }

        function addSalidaHandler(event) {
            event.preventDefault();
            const cod = document.getElementById('inputSalidaSearch').value.trim();
            const cant = parseFloat(document.getElementById('inputSalidaCant').value);
            const fe = document.getElementById('inputSalidaFecha').value;
            const activeWh = document.getElementById('headerAlmacenSelect').value;

            const master = getMaster();
            const item = master.find(p => p.codigoOsis === cod);
            if (!item) return alert('Producto no registrado en catálogo.');

            const stockData = calculateStockDataByWarehouse(activeWh);
            const currentItem = stockData.find(p => p.codigoOsis === cod);
            if(cant > currentItem.final) return alert(`Stock insuficiente. Disponible: ${currentItem.final}`);

            const movs = getMovs();
            movs.push({
                idOculta: 'OUT-' + Date.now(),
                tipoMov: 'SALIDA',
                codigoOsis: cod,
                producto: item.producto,
                cantidad: cant,
                fecha: fe,
                almacen: activeWh
            });
            saveMovs(movs);
            document.getElementById('formSalida').reset();
            renderAll();
            alert('Consumo manual registrado con éxito.');
        }

        // --- SISTEMA MULTIPRODUCTO DE TRASLADO ---
        function limpiarColaTrasladoYPrevisualizacion() {
            colaTraslado = [];
            document.getElementById('previewTraslado').style.display = 'none';
            document.getElementById('inputTransProducto').value = '';
            document.getElementById('inputTransCant').value = '';
            renderColaTraslado();
        }

        function actualizarPrevisualizacionTraslado(productoSeleccionado = null) {
            const previewEl = document.getElementById('previewTraslado');
            const cod = document.getElementById('inputTransProducto').value.trim();
            const whOrig = document.getElementById('inputTransWhOrigen').value;

            if (!cod) { previewEl.style.display = 'none'; return; }
            let p = productoSeleccionado;
            if (!p) {
                const stocks = calculateStockDataByWarehouse(whOrig);
                p = stocks.find(item => item.codigoOsis === cod);
            }

            if (p) {
                previewEl.style.display = 'block';
                previewEl.innerHTML = `📦 <strong>Producto Detectado:</strong> ${p.producto}<br>🔢 <strong>Stock en Origen (${whOrig}):</strong> <span>${p.final} ${p.um}</span>`;
            } else {
                previewEl.style.display = 'block';
                previewEl.innerHTML = `❌ Código no encontrado en almacén de origen seleccionado.`;
            }
        }

        function agregarProductoALaColaTraslado() {
            const whOrig = document.getElementById('inputTransWhOrigen').value;
            const whDest = document.getElementById('inputTransWhDestino').value;
            const cod = document.getElementById('inputTransProducto').value.trim();
            const cant = parseFloat(document.getElementById('inputTransCant').value);

            if (whOrig === whDest) return alert('El almacén de destino no puede ser igual al de origen.');
            if (!cod || isNaN(cant) || cant <= 0) return alert('Por favor, seleccione un producto y coloque una cantidad válida.');

            const stocksOrigen = calculateStockDataByWarehouse(whOrig);
            const pItem = stocksOrigen.find(p => p.codigoOsis === cod);

            if (!pItem) return alert('El producto no es válido o no existe.');

            // Calcular cuánto de este producto ya tenemos agregado a la cola para no sobregirar
            const cantidadYaEnCola = colaTraslado.filter(item => item.codigoOsis === cod).reduce((sum, item) => sum + item.cantidad, 0);
            const stockDisponibleEfectivo = pItem.final - cantidadYaEnCola;

            if (cant > stockDisponibleEfectivo) {
                return alert(`Stock insuficiente en Origen (${whOrig}). Disponible restante: ${stockDisponibleEfectivo} ${pItem.um}`);
            }

            // Añadir a la cola temporal
            colaTraslado.push({
                codigoOsis: pItem.codigoOsis,
                producto: pItem.producto,
                cantidad: cant,
                um: pItem.um
            });

            // Limpiar inputs específicos de producto
            document.getElementById('inputTransProducto').value = '';
            document.getElementById('inputTransCant').value = '';
            document.getElementById('previewTraslado').style.display = 'none';

            renderColaTraslado();
        }

        function removerDeColaTraslado(index) {
            colaTraslado.splice(index, 1);
            renderColaTraslado();
        }

        function renderColaTraslado() {
            const tbody = document.getElementById('colaTrasladoBody');
            if(!tbody) return;
            tbody.innerHTML = '';
            if(colaTraslado.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:gray;">Agregue productos para iniciar el traslado.</td></tr>`;
                return;
            }
            colaTraslado.forEach((item, index) => {
                tbody.innerHTML += `
                    <tr>
                        <td><strong>${item.codigoOsis}</strong></td>
                        <td>${item.producto}</td>
                        <td><strong>${item.cantidad}</strong></td>
                        <td>${item.um}</td>
                        <td style="text-align:center;"><button class="btn btn-danger" style="padding:4px 8px; font-size:11px;" onclick="removerDeColaTraslado(${index})">Remover</button></td>
                    </tr>
                `;
            });
        }

        function procesarYEnviarTraslado() {
            if (colaTraslado.length === 0) return alert('No hay productos en la cola de traslado.');

            const whOrig = document.getElementById('inputTransWhOrigen').value;
            const whDest = document.getElementById('inputTransWhDestino').value;
            const fe = document.getElementById('inputTransFecha').value;
            const motivoSel = document.getElementById('inputTransMotivo').value;
            const responsable = localStorage.getItem('kardexCurrentUser') || 'dtorres';

            const movs = getMovs();
            const uniqueId = Date.now();

            // Solo se descuenta el stock del almacén de ORIGEN. El ingreso en destino
            // queda pendiente hasta que el almacén receptor confirme la recepción física
            // desde la pestaña "Recepción de Traslados" (evita descuadres si el envío
            // se pierde, demora o llega incompleto).
            colaTraslado.forEach(item => {
                const keySalida = `TRAS-OUT-${uniqueId}-${item.codigoOsis}`;
                movs.push({ idOculta: keySalida, tipoMov: 'SALIDA', codigoOsis: item.codigoOsis, producto: `[TRASLADO A LOCAL ${whDest}] ${item.producto}`, cantidad: item.cantidad, fecha: fe, almacen: whOrig });
            });
            saveMovs(movs);

            // Crear el registro de la guía histórica en estado PENDIENTE de recepción
            const numeroGuiaCorrelativo = `TRAS-INT - ${String(Math.floor(Math.random() * 99999999)).padStart(8, '0')}`;
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            const nuevaGuia = {
                id: 'TRAS-' + uniqueId,
                fecha: fe,
                numeroGuia: numeroGuiaCorrelativo,
                almacenOrigen: whOrig,
                almacenDestino: whDest,
                productos: colaTraslado, // Array con múltiples productos
                responsable: responsable,
                motivo: motivoSel,
                estado: 'PENDIENTE',
                fechaRecepcion: null,
                recibidoPor: null
            };
            
            historial.unshift(nuevaGuia);
            localStorage.setItem('reclasificacionHistorial', JSON.stringify(historial));

            // Imprimir
            imprimirGuiaEstructura(nuevaGuia);
            
            // Reset de vistas
            colaTraslado = [];
            document.getElementById('inputTransProducto').value = '';
            document.getElementById('inputTransCant').value = '';
            document.getElementById('previewTraslado').style.display = 'none';

            renderAll();
            renderHistorialReclasificaciones();
            alert('¡Traslado registrado! Se descontó el stock del almacén de origen. Queda pendiente de recepción en destino.');
        }

        // --- RECEPCIÓN DE TRASLADOS (Ingreso confirmado en almacén destino) ---
        let idGuiaEnEdicionRecepcion = null;

        // Abre el modal de recepción permitiendo editar la cantidad realmente recibida
        // de cada producto (puede diferir de lo enviado por rotura, error de despacho, etc.)
        function abrirModalRecepcion(id) {
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            const guia = historial.find(item => item.id === id);
            if (!guia) return alert('Guía no encontrada.');
            if (guia.estado === 'RECIBIDO') return alert('Este traslado ya fue recibido anteriormente.');

            idGuiaEnEdicionRecepcion = id;
            document.getElementById('modalRecepcionGuiaNum').innerText = guia.numeroGuia;
            document.getElementById('modalRecepcionObs').value = '';

            const productos = guia.productos || [{ codigoOsis: guia.codigoOsis, producto: guia.producto, cantidad: guia.cantidad, um: guia.um }];
            const tbody = document.getElementById('modalRecepcionBody');
            tbody.innerHTML = productos.map((p, idx) => `
                <tr>
                    <td><strong>${p.codigoOsis}</strong></td>
                    <td>${p.producto}</td>
                    <td>${p.cantidad}</td>
                    <td>${p.um}</td>
                    <td><input type="number" min="0" step="any" value="${p.cantidad}" style="width:90px; padding:5px;" data-idx="${idx}" class="modalRecepcionCantInput"></td>
                </tr>
            `).join('');

            document.getElementById('modalRecepcionOverlay').style.display = 'flex';
        }

        function cerrarModalRecepcion() {
            idGuiaEnEdicionRecepcion = null;
            document.getElementById('modalRecepcionOverlay').style.display = 'none';
        }

        function confirmarRecepcionModal() {
            const id = idGuiaEnEdicionRecepcion;
            if (!id) return;
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            const guia = historial.find(item => item.id === id);
            if (!guia) return alert('Guía no encontrada.');

            const productos = guia.productos || [{ codigoOsis: guia.codigoOsis, producto: guia.producto, cantidad: guia.cantidad, um: guia.um }];
            const inputs = document.querySelectorAll('.modalRecepcionCantInput');
            const productosRecibidos = [];
            let hayDiferencia = false;
            inputs.forEach(input => {
                const idx = parseInt(input.getAttribute('data-idx'));
                const original = productos[idx];
                const cantRecibida = parseFloat(input.value);
                if (isNaN(cantRecibida) || cantRecibida < 0) { hayDiferencia = null; return; }
                if (cantRecibida !== original.cantidad) hayDiferencia = true;
                productosRecibidos.push({ ...original, cantidadEnviada: original.cantidad, cantidad: cantRecibida });
            });
            if (hayDiferencia === null) return alert('Hay cantidades inválidas. Revise los valores ingresados.');

            const responsableRecepcion = localStorage.getItem('kardexCurrentUser') || 'dtorres';
            const fechaHoy = new Date().toISOString().split('T')[0];
            const obs = document.getElementById('modalRecepcionObs').value.trim();

            const movs = getMovs();
            productosRecibidos.forEach(item => {
                if (item.cantidad <= 0) return;
                const keyIngreso = `TRAS-IN-${id}-${item.codigoOsis}`;
                movs.push({ idOculta: keyIngreso, tipoMov: 'INGRESO', codigoOsis: item.codigoOsis, producto: `[TRASLADO DESDE LOCAL ${guia.almacenOrigen}] ${item.producto}`, cantidad: item.cantidad, fecha: fechaHoy, almacen: guia.almacenDestino });
            });
            saveMovs(movs);

            guia.productosRecibidos = productosRecibidos;
            guia.estado = 'RECIBIDO';
            guia.fechaRecepcion = fechaHoy;
            guia.recibidoPor = responsableRecepcion;
            guia.observacionRecepcion = obs || (hayDiferencia ? 'Se registraron diferencias entre lo enviado y lo recibido.' : '');
            localStorage.setItem('reclasificacionHistorial', JSON.stringify(historial));

            cerrarModalRecepcion();
            renderAll();
            renderHistorialReclasificaciones();
            alert(hayDiferencia ? '¡Recepción confirmada con diferencias registradas! El stock ingresado corresponde a lo realmente recibido.' : '¡Recepción confirmada! El stock ya está disponible en tu almacén.');
        }

        // Elimina una recepción ya confirmada: revierte el ingreso de stock generado en el
        // almacén destino y devuelve la guía al estado PENDIENTE (vuelve a aparecer en
        // "Traslados Pendientes de Recibir" para poder procesarla de nuevo si fue un error).
        function eliminarRecepcionHistorial(id) {
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            const guia = historial.find(item => item.id === id);
            if (!guia) return alert('Guía no encontrada.');

            if (!confirm(`¿Eliminar la recepción de la guía ${guia.numeroGuia}? Esto revertirá el ingreso de stock (${guia.almacenDestino}) generado al confirmarla, y la guía volverá a quedar como PENDIENTE de recepción.`)) return;

            let movs = getMovs();
            movs = movs.filter(m => !(typeof m.idOculta === 'string' && m.idOculta.startsWith(`TRAS-IN-${id}-`)));
            saveMovs(movs);

            guia.estado = 'PENDIENTE';
            guia.fechaRecepcion = null;
            guia.recibidoPor = null;
            delete guia.productosRecibidos;
            delete guia.observacionRecepcion;
            localStorage.setItem('reclasificacionHistorial', JSON.stringify(historial));

            renderAll();
            renderHistorialReclasificaciones();
            alert('Ingreso revertido. La guía vuelve a estar pendiente de recepción.');
        }

        function renderRecepcionTraslados() {
            const bodyPend = document.getElementById('recepcionPendientesBody');
            const bodyHist = document.getElementById('recepcionHistorialBody');
            const labelEl = document.getElementById('recepcionAlmacenLabel');
            if (!bodyPend || !bodyHist) return;

            const headerSelect = document.getElementById('headerAlmacenSelect');
            const almacenActivo = headerSelect ? headerSelect.value : (localStorage.getItem('activeWarehouse') || '0008');
            if (labelEl) labelEl.innerText = almacenActivo;

            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];

            // Pendientes: guías con destino = almacén activo y estado PENDIENTE.
            // Las guías antiguas (sin campo "estado", creadas antes de esta función) se
            // consideran ya recibidas, pues en ese entonces el ingreso era automático.
            const pendientes = historial.filter(g => g.almacenDestino === almacenActivo && g.estado === 'PENDIENTE');

            if (pendientes.length === 0) {
                bodyPend.innerHTML = `<tr><td colspan="6" style="text-align:center; color:gray;">No hay traslados pendientes de recibir en este almacén.</td></tr>`;
            } else {
                bodyPend.innerHTML = pendientes.map(g => {
                    const totalItems = g.productos ? g.productos.length : 1;
                    return `
                        <tr>
                            <td>${g.fecha}</td>
                            <td><strong>${g.numeroGuia}</strong></td>
                            <td><span class="badge badge-bajo">${g.almacenOrigen}</span></td>
                            <td><strong>${totalItems} Productos</strong></td>
                            <td>${g.responsable}</td>
                            <td style="text-align:center;">
                                <button class="btn btn-success" style="padding:4px 10px; font-size:11px;" onclick="abrirModalRecepcion('${g.id}')"><i class="fa-solid fa-check"></i> Confirmar Recepción</button>
                                <button class="btn btn-info" style="padding:4px 10px; font-size:11px; margin-left:4px;" onclick='descargarGuiaPorId("${g.id}")'><i class="fa-solid fa-file-pdf"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
            }

            const recibidos = historial.filter(g => g.almacenDestino === almacenActivo && g.estado === 'RECIBIDO');
            if (recibidos.length === 0) {
                bodyHist.innerHTML = `<tr><td colspan="6" style="text-align:center; color:gray;">Aún no hay recepciones confirmadas en este almacén.</td></tr>`;
            } else {
                bodyHist.innerHTML = recibidos.map(g => {
                    const totalItems = g.productos ? g.productos.length : 1;
                    return `
                        <tr>
                            <td>${g.fechaRecepcion || '-'}</td>
                            <td><strong>${g.numeroGuia}</strong></td>
                            <td><span class="badge badge-bajo">${g.almacenOrigen}</span></td>
                            <td><strong>${totalItems} Productos</strong></td>
                            <td>${g.recibidoPor || '-'}</td>
                            <td style="text-align:center;">
                                <button class="btn btn-info" style="padding:4px 10px; font-size:11px;" onclick='descargarGuiaPorId("${g.id}")'><i class="fa-solid fa-file-pdf"></i></button>
                                <button class="btn btn-danger" style="padding:4px 10px; font-size:11px; margin-left:4px;" onclick="eliminarRecepcionHistorial('${g.id}')"><i class="fa-solid fa-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
            }

            // Badge de notificación en el ícono del menú lateral con el total de pendientes
            // en TODOS los almacenes (para que el usuario vea que hay algo esperando aunque
            // esté viendo otro almacén activo).
            const badgeEl = document.getElementById('recepcionBadgeCount');
            if (badgeEl) {
                const totalPendientesGlobal = historial.filter(g => g.estado === 'PENDIENTE').length;
                if (totalPendientesGlobal > 0) {
                    badgeEl.innerText = totalPendientesGlobal;
                    badgeEl.style.display = 'flex';
                } else {
                    badgeEl.style.display = 'none';
                }
            }
        }

        function renderHistorialReclasificaciones() {
            const tbody = document.getElementById('reclasificacionHistoryBody');
            if (!tbody) return;
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            if (historial.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:gray;">Ningún traslado registrado aún.</td></tr>`;
                return;
            }
            tbody.innerHTML = historial.map(item => {
                const totalItems = item.productos ? item.productos.length : 1;
                const detalleItem = item.productos ? `${totalItems} Productos` : `1 Prod: (${item.codigoOsis})`;
                // Las guías antiguas sin campo "estado" se muestran como RECIBIDO (retrocompatibilidad).
                const estaPendiente = item.estado === 'PENDIENTE';
                const estadoBadge = estaPendiente
                    ? `<span class="badge badge-bajo"><i class="fa-solid fa-truck"></i> PENDIENTE</span>`
                    : `<span class="badge badge-optimo"><i class="fa-solid fa-check"></i> RECIBIDO</span>`;
                return `
                    <tr>
                        <td>${item.fecha}</td>
                        <td><strong>${item.numeroGuia}</strong></td>
                        <td><span class="badge badge-bajo">${item.almacenOrigen}</span></td>
                        <td><span class="badge badge-optimo">${item.almacenDestino}</span></td>
                        <td><strong>${detalleItem}</strong></td>
                        <td>${item.responsable}</td>
                        <td>${estadoBadge}</td>
                        <td style="text-align:center;">
                            <button class="btn btn-info" style="padding:4px 10px; font-size:11px;" onclick='descargarGuiaPorId("${item.id}")'><i class="fa-solid fa-file-pdf"></i> Guía PDF</button>
                            <button class="btn btn-danger" style="padding:4px 10px; font-size:11px; margin-left:4px;" onclick='eliminarGuiaHistorial("${item.id}")'><i class="fa-solid fa-trash"></i></button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        // Elimina por completo una guía de traslado del historial. Si la guía estaba PENDIENTE,
        // revierte la salida de stock del almacén origen (nunca llegó a salir realmente).
        // Si la guía ya estaba RECIBIDA, revierte también el ingreso registrado en destino,
        // para que el kardex de ambos almacenes quede cuadrado tras el borrado.
        function eliminarGuiaHistorial(id) {
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            const guia = historial.find(item => item.id === id);
            if (!guia) return;

            const mensaje = guia.estado === 'PENDIENTE'
                ? `¿Eliminar la guía ${guia.numeroGuia}? Esto también revertirá la salida de stock registrada en el almacén origen (${guia.almacenOrigen}), ya que nunca fue recibida.`
                : `¿Eliminar la guía ${guia.numeroGuia}? Esto también revertirá el ingreso de stock ya confirmado en el almacén destino (${guia.almacenDestino}) y la salida en el almacén origen (${guia.almacenOrigen}). Esta acción no se puede deshacer.`;
            if (!confirm(mensaje)) return;

            const uniqueId = id.replace('TRAS-', '');
            let movs = getMovs();
            movs = movs.filter(m => !(typeof m.idOculta === 'string' && (m.idOculta.startsWith(`TRAS-OUT-${uniqueId}-`) || m.idOculta.startsWith(`TRAS-IN-${id}-`))));
            saveMovs(movs);

            const nuevoHistorial = historial.filter(item => item.id !== id);
            localStorage.setItem('reclasificacionHistorial', JSON.stringify(nuevoHistorial));

            renderAll();
            renderHistorialReclasificaciones();
            alert('Guía eliminada y stock revertido correctamente.');
        }

        function descargarGuiaPorId(id) {
            const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
            const guia = historial.find(item => item.id === id);
            if (guia) imprimirGuiaEstructura(guia);
        }

        function imprimirGuiaEstructura(data) {
            document.getElementById('pdfGuidNumber').innerText = data.numeroGuia;
            document.getElementById('pdfFecha').innerText = data.fecha;
            document.getElementById('pdfPartida').innerText = direccionesLocales[data.almacenOrigen];
            document.getElementById('pdfLlegada').innerText = direccionesLocales[data.almacenDestino];
            document.getElementById('pdfDocRef').innerText = `KARDEX-TR-${data.fecha.replace(/-/g, '')}`;
            document.getElementById('pdfAlmacenEnvia').innerText = nombresAlmacenes[data.almacenOrigen] || data.almacenOrigen;
            document.getElementById('pdfAlmacenRecibe').innerText = nombresAlmacenes[data.almacenDestino] || data.almacenDestino;

            // Marcar en el recuadro "Detalle del Motivo" la opción elegida al crear el traslado.
            // Las guías antiguas sin campo "motivo" se muestran como "Traslado entre locales" (retrocompatibilidad).
            for (let i = 1; i <= 8; i++) {
                const chk = document.getElementById(`chkMot${i}`);
                if (chk) chk.checked = false;
            }
            const motivoMarcado = data.motivo || 'chkMot4';
            if (document.getElementById(motivoMarcado)) document.getElementById(motivoMarcado).checked = true;

            // Observación extra si la recepción tuvo diferencias frente a lo enviado
            document.getElementById('pdfObsExtra').innerText = data.observacionRecepcion ? ` | Nota de recepción: ${data.observacionRecepcion}` : '';

            const tbodyPdf = document.getElementById('pdfTableBody');
            tbodyPdf.innerHTML = '';
            let totalCantidad = 0;

            // Estructurar filas dinámicas en el PDF si es multiproducto
            if (data.productos && Array.isArray(data.productos)) {
                data.productos.forEach((item, index) => {
                    totalCantidad += parseFloat(item.cantidad) || 0;
                    tbodyPdf.innerHTML += `
                        <tr>
                            <td style="text-align:center;">${index + 1}</td>
                            <td>${item.codigoOsis}</td>
                            <td>${item.producto.toUpperCase()}</td>
                            <td style="text-align:center; font-weight:bold;">${item.cantidad}</td>
                            <td style="text-align:center;">${item.um}</td>
                        </tr>
                    `;
                });
            } else {
                // Retrocompatibilidad con guías antiguas de un solo producto
                totalCantidad = parseFloat(data.cantidad) || 0;
                tbodyPdf.innerHTML = `
                    <tr>
                        <td style="text-align:center;">1</td>
                        <td>${data.codigoOsis}</td>
                        <td>${data.producto.toUpperCase()}</td>
                        <td style="text-align:center; font-weight:bold;">${data.cantidad}</td>
                        <td style="text-align:center;">${data.um}</td>
                    </tr>
                `;
            }

            document.getElementById('pdfTableFoot').innerHTML = `
                <tr>
                    <td colspan="3" style="text-align:right; font-weight:bold;">TOTAL CANTIDAD DE PRODUCTOS:</td>
                    <td style="text-align:center; font-weight:bold;">${totalCantidad}</td>
                    <td></td>
                </tr>
            `;

            const element = document.getElementById('pdfDocument');
            const opt = { margin: 0.1, filename: `Guia_Traslado_${data.numeroGuia.replace(/\s+/g, '')}.pdf`, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' } };
            html2pdf().set(opt).from(element).save();
        }

        function addNewProductIndividual(event) {
            event.preventDefault();
            const cost = document.getElementById('newCostos').value.trim();
            const tip = document.getElementById('newTipo').value.trim();
            const cod = document.getElementById('newCodigo').value.trim();
            const prod = document.getElementById('newProducto').value.trim();
            const um = document.getElementById('newUM').value.trim();
            const stIni = parseFloat(document.getElementById('newStockInicial').value);
            const stAle = parseFloat(document.getElementById('newStockAlerta').value);

            let master = getMaster();
            if(master.some(p => p.codigoOsis === cod)) return alert('El código OSIS ya existe.');
            master.push({ costosOsis: cost, tipo: tip, codigoOsis: cod, producto: prod, um: um, stockInicial: stIni, stockAlerta: stAle });
            saveMaster(master);
            document.getElementById('formNewProduct').reset();
            renderAll();
            alert('Producto agregado con éxito.');
        }

        function eliminarDelCatalogo(cod) {
            if(!confirm('¿Seguro que desea eliminar este producto del catálogo?')) return;
            let master = getMaster();
            master = master.filter(p => p.codigoOsis !== cod);
            saveMaster(master);
            renderAll();
        }

        function processMassivePaste() {
            const text = document.getElementById('massiveTextarea').value.trim();
            if (!text) return alert('Área de texto vacía.');
            const lines = text.split('\n');
            let master = getMaster();
            lines.forEach(line => {
                const parts = line.split('\t');
                if (parts.length >= 7) {
                    const cod = parts[2].trim();
                    if (!master.some(p => p.codigoOsis === cod)) {
                        master.push({ costosOsis: parts[0].trim(), tipo: parts[1].trim(), codigoOsis: cod, producto: parts[3].trim(), um: parts[4].trim(), stockInicial: parseFloat(parts[5]) || 0, stockAlerta: parseFloat(parts[6]) || 0 });
                    }
                }
            });
            saveMaster(master);
            document.getElementById('massiveTextarea').value = '';
            renderAll();
            alert('Importación masiva completada.');
        }

        // --- MÓDULO DE REPORTES ---
        function generarReporte() {
            const tipo = document.getElementById('reporteTipo').value;
            const almacenFiltro = document.getElementById('reporteAlmacen').value;
            const desde = document.getElementById('reporteFechaDesde').value;
            const hasta = document.getElementById('reporteFechaHasta').value;

            const dentroDeRango = (fecha) => {
                if (!fecha) return true;
                if (desde && fecha < desde) return false;
                if (hasta && fecha > hasta) return false;
                return true;
            };
            const dentroDeAlmacen = (alm) => almacenFiltro === 'TODOS' || alm === almacenFiltro;

            let headers = [], rows = [], titulo = '', resumenCards = [];

            if (tipo === 'stock') {
                titulo = 'Reporte de Stock Actual';
                headers = ['ALMACÉN', 'CÓDIGO OSIS', 'PRODUCTO', 'U.M', 'STOCK INICIAL', 'INGRESOS', 'SALIDAS', 'STOCK FINAL', 'ALERTA', 'ESTADO'];
                const almacenes = almacenFiltro === 'TODOS' ? ['0008', '0001'] : [almacenFiltro];
                let totalStockGlobal = 0, totalAlertas = 0;
                almacenes.forEach(wh => {
                    calculateStockDataByWarehouse(wh).forEach(p => {
                        totalStockGlobal += p.final;
                        if (p.final <= p.stockAlerta) totalAlertas++;
                        rows.push([wh, p.codigoOsis, p.producto, p.um, p.stockInicial, p.ingreso, p.consumo, p.final, p.stockAlerta, p.final <= p.stockAlerta ? 'BAJO' : 'OK']);
                    });
                });
                resumenCards = [
                    { label: 'Stock Total', value: totalStockGlobal },
                    { label: 'Ítems en Alerta', value: totalAlertas },
                    { label: 'Filas Listadas', value: rows.length }
                ];
            } else if (tipo === 'ingresos' || tipo === 'salidas') {
                const tipoMov = tipo === 'ingresos' ? 'INGRESO' : 'SALIDA';
                titulo = tipo === 'ingresos' ? 'Reporte de Ingresos' : 'Reporte de Salidas';
                headers = ['FECHA', 'ALMACÉN', 'CÓDIGO OSIS', 'PRODUCTO', 'CANTIDAD'];
                const movs = getMovs().filter(m => m.tipoMov === tipoMov && dentroDeAlmacen(m.almacen || '0008') && dentroDeRango(m.fecha));
                let totalCant = 0;
                movs.slice().reverse().forEach(m => {
                    totalCant += parseFloat(m.cantidad) || 0;
                    rows.push([m.fecha, m.almacen || '0008', m.codigoOsis, m.producto, m.cantidad]);
                });
                resumenCards = [
                    { label: 'Total Movimientos', value: movs.length },
                    { label: 'Cantidad Total', value: totalCant }
                ];
            } else if (tipo === 'pedidos') {
                titulo = 'Reporte de Pedidos de Producción';
                headers = ['FECHA', 'N° PEDIDO', 'ÁREA', 'ITEMS', 'RESPONSABLE', 'ESTADO'];
                const historial = getPedidosHistorial();
                const filtrado = historial.filter(p => dentroDeRango(p.fecha));
                filtrado.forEach(p => rows.push([p.fecha, p.numeroPedido, p.area, p.items.length, p.responsable, p.estado]));
                resumenCards = [
                    { label: 'Pedidos Emitidos', value: filtrado.length },
                    { label: 'Pendientes', value: filtrado.filter(p => p.estado === 'PENDIENTE').length },
                    { label: 'Despachados', value: filtrado.filter(p => p.estado === 'DESPACHADO').length }
                ];
            } else if (tipo === 'traslados') {
                titulo = 'Reporte de Traslados (Guías Emitidas)';
                headers = ['FECHA', 'N° GUÍA', 'ORIGEN', 'DESTINO', 'ITEMS', 'RESPONSABLE', 'ESTADO'];
                const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
                const filtrado = historial.filter(g => dentroDeRango(g.fecha) && (almacenFiltro === 'TODOS' || g.almacenOrigen === almacenFiltro || g.almacenDestino === almacenFiltro));
                filtrado.forEach(g => rows.push([g.fecha, g.numeroGuia, g.almacenOrigen, g.almacenDestino, g.productos ? g.productos.length : 1, g.responsable, g.estado || 'RECIBIDO']));
                resumenCards = [
                    { label: 'Guías Emitidas', value: filtrado.length },
                    { label: 'Pendientes', value: filtrado.filter(g => g.estado === 'PENDIENTE').length },
                    { label: 'Recibidas', value: filtrado.filter(g => g.estado !== 'PENDIENTE').length }
                ];
            } else if (tipo === 'recepciones') {
                titulo = 'Reporte de Recepciones Confirmadas';
                headers = ['FECHA RECEPCIÓN', 'N° GUÍA', 'ORIGEN', 'DESTINO', 'ITEMS', 'RECIBIDO POR', 'OBSERVACIÓN'];
                const historial = JSON.parse(localStorage.getItem('reclasificacionHistorial')) || [];
                const filtrado = historial.filter(g => g.estado === 'RECIBIDO' && dentroDeRango(g.fechaRecepcion) && (almacenFiltro === 'TODOS' || g.almacenDestino === almacenFiltro));
                filtrado.forEach(g => rows.push([g.fechaRecepcion, g.numeroGuia, g.almacenOrigen, g.almacenDestino, g.productos ? g.productos.length : 1, g.recibidoPor, g.observacionRecepcion || '-']));
                resumenCards = [{ label: 'Recepciones', value: filtrado.length }];
            }

            document.getElementById('reporteTituloResultado').innerText = titulo;
            document.getElementById('reporteTablaHead').innerHTML = `<tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>`;
            const tbody = document.getElementById('reporteTablaBody');
            tbody.innerHTML = rows.length === 0
                ? `<tr><td colspan="${headers.length}" style="text-align:center; color:gray; padding:16px;">No hay datos para los filtros seleccionados.</td></tr>`
                : rows.map(r => `<tr>${r.map(c => `<td>${(c === null || c === undefined || c === '') ? '-' : c}</td>`).join('')}</tr>`).join('');

            document.getElementById('reporteResumenCards').innerHTML = resumenCards.map(c => `
                <div class="metric-card"><div class="metric-info"><h4>${c.label}</h4><p>${c.value}</p></div></div>
            `).join('');

            reporteActualData = { headers, rows, titulo };
        }

        function exportarReporteCSV() {
            if (!reporteActualData || reporteActualData.rows.length === 0) return alert('Primero genere un reporte con datos para exportar.');
            const { headers, rows, titulo } = reporteActualData;
            let csv = headers.join(';') + '\n';
            rows.forEach(r => { csv += r.map(c => `"${((c === null || c === undefined) ? '' : c).toString().replace(/"/g, '""')}"`).join(';') + '\n'; });
            const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${titulo.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
        }

        function imprimirReporte() {
            if (!reporteActualData || reporteActualData.rows.length === 0) return alert('Primero genere un reporte con datos para imprimir.');
            const element = document.getElementById('reporteContainer');
            const opt = { margin: 0.3, filename: `${reporteActualData.titulo.replace(/\s+/g, '_')}.pdf`, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' } };
            html2pdf().set(opt).from(element).save();
        }

        function switchTab(id) {
            const permisos = JSON.parse(localStorage.getItem('kardexCurrentUserPermisos'));
            if (id !== 'perfil' && permisos && !permisos.includes(id)) return; // el perfil actual no tiene acceso a esta interfaz
            document.querySelectorAll('.content-body').forEach(el => el.classList.remove('active'));
            document.getElementById(`tab-${id}`).classList.add('active');
            renderAll();
        }

        // --- MI PERFIL: cada usuario puede cambiar su propia contraseña sin pasar por el admin ---
        function cambiarMiPassword() {
            const userActual = localStorage.getItem('kardexCurrentUser');
            const passActual = document.getElementById('perfilPassActual').value;
            const passNueva = document.getElementById('perfilPassNueva').value;
            const passConfirmar = document.getElementById('perfilPassConfirmar').value;
            const errorEl = document.getElementById('perfilPassError');
            const okEl = document.getElementById('perfilPassOk');
            errorEl.style.display = 'none';
            okEl.style.display = 'none';

            let lista = JSON.parse(localStorage.getItem('kardexUsuariosPermitidos')) || [];
            const idx = lista.findIndex(u => u.user === userActual);
            if (idx === -1) {
                errorEl.innerText = 'No se pudo identificar tu usuario. Cierra sesión e ingresa nuevamente.';
                errorEl.style.display = 'block';
                return;
            }
            if (lista[idx].pass !== passActual) {
                errorEl.innerText = 'La contraseña actual ingresada no es correcta.';
                errorEl.style.display = 'block';
                return;
            }
            if (passNueva.trim().length < 4) {
                errorEl.innerText = 'La nueva contraseña debe tener al menos 4 caracteres.';
                errorEl.style.display = 'block';
                return;
            }
            if (passNueva !== passConfirmar) {
                errorEl.innerText = 'La confirmación no coincide con la nueva contraseña.';
                errorEl.style.display = 'block';
                return;
            }

            lista[idx].pass = passNueva.trim();
            localStorage.setItem('kardexUsuariosPermitidos', JSON.stringify(lista));

            document.getElementById('perfilPassActual').value = '';
            document.getElementById('perfilPassNueva').value = '';
            document.getElementById('perfilPassConfirmar').value = '';
            okEl.innerText = 'Tu contraseña se actualizó correctamente.';
            okEl.style.display = 'block';
        }
