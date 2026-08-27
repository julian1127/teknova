document.addEventListener('DOMContentLoaded', () => {
    const wizardStepLabel = document.getElementById('wizardStepLabel');
    const wizardProgress = document.getElementById('wizardProgress');
    const wizardMessage = document.getElementById('wizardMessage');
    const wizardContent = document.getElementById('wizardContent');
    const wizardBack = document.getElementById('wizardBack');
    const wizardNext = document.getElementById('wizardNext');

    const wizardSteps = [
        { id: 'device', title: 'Tipo de dispositivo', description: 'Selecciona el tipo de dispositivo.' },
        { id: 'brand', title: 'Marca', description: 'Selecciona la marca del celular.' },
        { id: 'model', title: 'Modelo', description: 'Selecciona el modelo exacto.' },
        { id: 'service', title: 'Servicio', description: 'Selecciona el servicio que necesitas.' },
        { id: 'summary', title: 'Confirmación', description: 'Revisa los detalles y solicita por WhatsApp.' }
    ];

    const state = {
        stepIndex: 0,
        device: null,
        brand: null,
        model: null,
        service: null
    };

    let wizardData = null;

    wizardBack.addEventListener('click', handleBack);
    wizardNext.addEventListener('click', handleNext);

    initWizard();

    async function initWizard() {
        try {
            const data = await fetchJson('services-data.json');
            wizardData = data;
            renderCurrentStep();
        } catch (error) {
            wizardContent.innerHTML = `<p class="wizard-error">No se pudo cargar la información de servicios. Vuelve a intentarlo más tarde.</p>`;
            console.error(error);
        }
    }

    async function fetchJson(url) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Error cargando ${url}`);
        }
        return response.json();
    }

    function handleBack() {
        if (state.stepIndex === 0) return;

        state.stepIndex -= 1;
        if (state.stepIndex < 4) {
            state.service = null;
        }
        if (state.stepIndex < 3) {
            state.model = null;
        }
        if (state.stepIndex < 2) {
            state.brand = null;
        }

        renderCurrentStep();
    }

    function handleNext() {
        if (!canContinue()) return;

        if (state.stepIndex === wizardSteps.length - 1) {
            resetWizard();
            return;
        }

        state.stepIndex += 1;
        renderCurrentStep();
    }

    function canContinue() {
        switch (wizardSteps[state.stepIndex].id) {
            case 'device': return Boolean(state.device);
            case 'brand': return Boolean(state.brand);
            case 'model': return Boolean(state.model);
            case 'service': return Boolean(state.service);
            default: return true;
        }
    }

    function renderCurrentStep() {
        const step = wizardSteps[state.stepIndex];
        wizardStepLabel.textContent = `Paso ${state.stepIndex + 1} de ${wizardSteps.length}`;
        wizardProgress.style.width = `${((state.stepIndex + 1) / wizardSteps.length) * 100}%`;
        wizardMessage.textContent = step.description;
        wizardBack.disabled = state.stepIndex === 0;
        wizardNext.disabled = !canContinue();
        wizardNext.textContent = state.stepIndex === wizardSteps.length - 1 ? 'Reiniciar' : 'Siguiente';

        switch (step.id) {
            case 'device': return renderDeviceStep();
            case 'brand': return renderBrandStep();
            case 'model': return renderModelStep();
            case 'service': return renderServiceStep();
            case 'summary': return renderSummaryStep();
        }
    }

    function renderDeviceStep() {
        const devices = wizardData.dispositivos || [{ id: 'celular', nombre: 'Celular', descripcion: 'Reparación de celulares.' }];
        wizardContent.innerHTML = renderOptions(devices, state.device, 'device');
        attachOptionListeners();
    }

    function renderBrandStep() {
        const brands = getBrandOptions();
        wizardContent.innerHTML = renderOptions(brands, state.brand, 'brand', 'Escoge tu marca.');
        attachOptionListeners();
    }

    function renderModelStep() {
        const models = getModelOptions(state.brand);
        wizardContent.innerHTML = `
            <div class="wizard-model-entry">
                <label for="modelInput">Modelo</label>
                <input id="modelInput" class="wizard-model-input" type="text" placeholder="Ej. Galaxy A55" value="${state.model || ''}" autocomplete="off" />
            </div>
            ${models.length > 0 ? renderOptions(models, state.model, 'model', 'Elige un modelo de la lista o escribe el tuyo.') : '<p class="wizard-error">No hay modelos registrados para esta marca. Escribe el tuyo.</p>'}
        `;
        attachOptionListeners();

        const modelInput = document.getElementById('modelInput');
        if (modelInput) {
            modelInput.addEventListener('input', (event) => {
                state.model = event.target.value.trim();
                state.service = null;
                wizardNext.disabled = !canContinue();
                updateModelCardSelection();
            });
        }
    }

    function renderServiceStep() {
        const services = getServiceOptions(state.brand, state.model);
        wizardContent.innerHTML = services.length > 0
            ? renderOptions(services, state.service, 'service', null, true, true)
            : '<p class="wizard-error">No hay servicios disponibles para este modelo.</p>';
        attachOptionListeners();
    }

    function updateModelCardSelection() {
        const modelInput = document.getElementById('modelInput');
        const value = modelInput?.value.trim().toLowerCase() || '';
        const cards = wizardContent.querySelectorAll('.option-card[data-step="model"]');
        cards.forEach(card => {
            const cardValue = (card.dataset.value || '').toLowerCase();
            if (value !== '' && cardValue === value) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });
    }

    function renderSummaryStep() {
        const service = getSelectedService();
        const deviceLabel = getDeviceLabel(state.device);
        const brandLabel = getBrandLabel(state.brand);
        const modelLabel = state.model || '-';
        const imageUrl = service.imagen || 'img/modulo.jpg';
        const whatsappText = service.whatsapp || `Hola, necesito ${service.nombre} para ${brandLabel} ${modelLabel}.`;
        const whatsappUrl = `https://wa.me/543417496188?text=${encodeURIComponent(whatsappText)}`;

        wizardContent.innerHTML = `
            <article class="wizard-card">
                <h3>Resumen de tu solicitud</h3>
                <div class="wizard-summary">
                    <div class="wizard-summary-image">
                        <img src="${imageUrl}" alt="${deviceLabel}">
                    </div>
                    <div class="wizard-summary-details">
                        <div class="wizard-card-item"><strong>Dispositivo</strong><span>${deviceLabel}</span></div>
                        <div class="wizard-card-item"><strong>Marca</strong><span>${brandLabel}</span></div>
                        <div class="wizard-card-item"><strong>Modelo</strong><span>${modelLabel}</span></div>
                        <div class="wizard-card-item"><strong>Servicio</strong><span>${service.nombre}</span></div>
                        <div class="wizard-card-item"><strong>Precio</strong><span>${service.precio || '-'}</span></div>
                        <div class="wizard-card-item"><strong>Tiempo</strong><span>${service.tiempo || '-'}</span></div>
                        <div class="wizard-card-item"><strong>Garantía</strong><span>${service.garantia || '-'}</span></div>
                    </div>
                </div>
                <div class="wizard-card-summary">
                    <div class="summary-note">Si todo está correcto, toca el botón para abrir WhatsApp.</div>
                    <a class="btn" href="${whatsappUrl}" target="_blank" rel="noreferrer">Solicitar por WhatsApp</a>
                </div>
            </article>
        `;
    }

    function renderOptions(items, selectedValue, stepName, subtitle = null, showPrice = false, showImage = false) {
        return `
            <div class="wizard-grid">
                ${items.map(item => `
                    <button type="button" class="option-card${selectedValue === item.id || selectedValue === item.nombre ? ' selected' : ''}" data-step="${stepName}" data-value="${item.id || item.nombre}">
                        ${showImage && item.imagen ? `
                            <div class="option-card-image">
                                <img src="${item.imagen}" alt="${item.nombre}">
                            </div>
                        ` : ''}
                        <div class="option-card-copy">
                            <h3>${item.nombre}</h3>
                            <p>${subtitle || item.descripcion || ''}</p>
                        </div>
                        ${showPrice ? `<div class="summary-note">${item.precio || ''}</div>` : ''}
                    </button>
                `).join('')}
            </div>
        `;
    }

    function attachOptionListeners() {
        const cards = wizardContent.querySelectorAll('.option-card');
        cards.forEach(card => {
            card.addEventListener('click', () => selectOption(card.dataset.step, card.dataset.value));
            card.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    card.click();
                }
            });
        });
    }

    function selectOption(stepName, value) {
        if (stepName === 'device') {
            state.device = value;
            state.brand = null;
            state.model = null;
            state.service = null;
        }
        if (stepName === 'brand') {
            state.brand = value;
            state.model = null;
            state.service = null;
        }
        if (stepName === 'model') {
            state.model = value;
            state.service = null;
        }
        if (stepName === 'service') {
            state.service = value;
        }

        wizardNext.disabled = !canContinue();
        renderCurrentStep();
    }

    function getBrandOptions() {
        const brands = [];
        const seen = new Set();
        wizardData.servicios.forEach(service => {
            service.marcas?.forEach(brand => {
                if (!seen.has(brand.id)) {
                    seen.add(brand.id);
                    brands.push({ id: brand.id, nombre: brand.nombre || brand.id, descripcion: 'Selecciona tu marca.' });
                }
            });
        });
        return brands.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    }

    function getModelOptions(brandId) {
        const brand = wizardData.marcas?.find(item => item.id === brandId);
        if (brand?.modelos?.length) {
            return brand.modelos.map(model => ({ nombre: model.nombre, descripcion: model.descripcion || 'Selecciona tu modelo.' }));
        }

        const models = [];
        const seen = new Set();
        wizardData.servicios.forEach(service => {
            const serviceBrand = service.marcas?.find(item => item.id === brandId);
            serviceBrand?.modelos?.forEach(model => {
                if (!seen.has(model.nombre)) {
                    seen.add(model.nombre);
                    models.push({ nombre: model.nombre, descripcion: model.descripcion || 'Selecciona tu modelo.' });
                }
            });
        });
        return models.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    }

    function getServiceOptions(brandId, modelName) {
        const exactMatches = [];
        const fallbackServices = [];
        wizardData.servicios.forEach(service => {
            const brand = service.marcas?.find(item => item.id === brandId);
            if (!brand) return;

            const model = brand.modelos?.find(entry => entry.nombre.toLowerCase() === (modelName || '').toLowerCase());
            const image = model?.imagen || service.imagen || '';
            if (model) {
                exactMatches.push({
                    id: service.id,
                    nombre: service.nombre,
                    descripcion: model.descripcion || service.descripcion || '',
                    precio: model.precio || service.precioBase || '-',
                    tiempo: model.tiempo || service.tiempoBase || '-',
                    garantia: model.garantia || service.garantiaBase || '-',
                    whatsapp: model.whatsapp || '',
                    imagen: image
                });
                return;
            }

            fallbackServices.push({
                id: service.id,
                nombre: service.nombre,
                descripcion: service.descripcion || '',
                precio: service.precioBase || '-',
                tiempo: service.tiempoBase || '-',
                garantia: service.garantiaBase || '-',
                whatsapp: '',
                imagen: image
            });
        });

        return (exactMatches.length > 0 ? exactMatches : fallbackServices).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    }

    function getDeviceLabel(deviceId) {
        return wizardData.dispositivos?.find(device => device.id === deviceId)?.nombre || deviceId || '-';
    }

    function getBrandLabel(brandId) {
        return getBrandOptions().find(brand => brand.id === brandId)?.nombre || brandId || '-';
    }

    function getSelectedService() {
        return getServiceOptions(state.brand, state.model).find(service => service.id === state.service) || { nombre: '-', precio: '-', tiempo: '-', garantia: '-', whatsapp: '' };
    }

    function resetWizard() {
        state.stepIndex = 0;
        state.device = null;
        state.brand = null;
        state.model = null;
        state.service = null;
        renderCurrentStep();
    }
});