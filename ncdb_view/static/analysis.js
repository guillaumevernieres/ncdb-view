document.addEventListener("DOMContentLoaded", () => {
    // Dropdowns
    const selectDataset = document.getElementById("select-dataset");
    const selectObsspace = document.getElementById("select-obsspace");
    const selectVariable = document.getElementById("select-variable");
    const selectAttribute = document.getElementById("select-attribute");
    
    // Actions
    const btnAddSpec = document.getElementById("btn-add-spec");
    const btnClear = document.getElementById("btn-clear");
    const btnRender = document.getElementById("btn-render");
    
    // Containers
    const specsBasket = document.getElementById("specs-basket");
    const canvasSection = document.getElementById("canvas-section");
    const plotLoading = document.getElementById("plot-loading");
    const plotImg = document.getElementById("plot-img");

    // Header Metadata Elements
    const dbFilename = document.getElementById("db-filename");
    const dbMetaCount = document.getElementById("db-meta-count");

    let activeSpecs = [];

    // Pull database identity and apply full path tooltip text to the view
    async function loadDbInfo() {
        try {
            const res = await fetch("/info");
            if (!res.ok) throw new Error();
            const data = await res.json();
            const fullPath = data.db_path;
            
            const filename = fullPath.split('/').pop() || fullPath;
            dbFilename.textContent = filename;
            dbFilename.setAttribute("title", fullPath);
        } catch (err) {
            dbFilename.textContent = "Error loading DB";
        }
    }

    // Initialize dataset dropdown matrix
    async function initDatasets() {
        try {
            const res = await fetch("/datasets");
            if (!res.ok) throw new Error();
            const datasets = await res.json();
            
            dbMetaCount.textContent = `${datasets.length} dataset${datasets.length === 1 ? '' : 's'}`;
            selectDataset.innerHTML = '<option value="">-- Choose Dataset --</option>';
            
            datasets.forEach(ds => {
                const shortPath = ds.root_dir.split('/').pop() || ds.root_dir;
                selectDataset.innerHTML += `<option value="${ds.id}">${ds.name} (${shortPath})</option>`;
            });
        } catch (err) {
            console.error("Failed to sync structural properties");
        }
    }

    // Cascading Option Chaining Listeners
    selectDataset.addEventListener("change", async () => {
        const dsId = selectDataset.value;
        resetDropdowns([selectObsspace, selectVariable, selectAttribute], true);
        btnAddSpec.disabled = true;

        if (!dsId) return;

        const res = await fetch(`/obsspaces/${dsId}`);
        const obsspaces = await res.json();
        
        selectObsspace.innerHTML = '<option value="">-- Choose Obs Space --</option>';
        obsspaces.forEach(obs => {
            selectObsspace.innerHTML += `<option value="${obs}">${obs}</option>`;
        });
        selectObsspace.disabled = false;
    });

    selectObsspace.addEventListener("change", async () => {
        const dsId = selectDataset.value;
        const obsName = selectObsspace.value;
        resetDropdowns([selectVariable, selectAttribute], true);
        btnAddSpec.disabled = true;

        if (!obsName) return;

        const res = await fetch(`/variables/${dsId}/${encodeURIComponent(obsName)}`);
        const variables = await res.json();

        selectVariable.innerHTML = '<option value="">-- Choose Variable --</option>';
        variables.forEach(v => {
            selectVariable.innerHTML += `<option value="${v}">${v}</option>`;
        });
        selectVariable.disabled = false;
    });

    selectVariable.addEventListener("change", async () => {
        const dsId = selectDataset.value;
        const obsName = selectObsspace.value;
        const varName = selectVariable.value;
        resetDropdowns([selectAttribute], true);
        btnAddSpec.disabled = true;

        if (!varName) return;

        const res = await fetch("/attributes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dataset: parseInt(dsId, 10), obsspace: obsName, variable: varName })
        });
        const data = await res.json();

        selectAttribute.innerHTML = '<option value="">-- Choose Attribute --</option>';
        data.attributes.forEach(attr => {
            selectAttribute.innerHTML += `<option value="${attr}">${attr}</option>`;
        });
        selectAttribute.disabled = false;
    });

    selectAttribute.addEventListener("change", () => {
        btnAddSpec.disabled = !selectAttribute.value;
    });

    function resetDropdowns(dropdowns, disable) {
        dropdowns.forEach(d => {
            d.innerHTML = '<option value="">-- Select parent dependency --</option>';
            d.disabled = disable;
        });
    }

    // Basket Staging Queue Management
    btnAddSpec.addEventListener("click", () => {
        const spec = {
            dataset_id: parseInt(selectDataset.value, 10),
            dataset_name: selectDataset.options[selectDataset.selectedIndex].text,
            obsspace: selectObsspace.value,
            variable: selectVariable.value,
            attribute: selectAttribute.value,
            mode: "history"
        };

        activeSpecs.push(spec);
        renderBasket();
    });

    function renderBasket() {
        specsBasket.innerHTML = "";
        
        if (activeSpecs.length === 0) {
            specsBasket.innerHTML = '<li class="text-xs text-gray-400 italic py-1 empty-msg">No specifications added yet.</li>';
            btnRender.classList.add("hidden");
            return;
        }

        btnRender.classList.remove("hidden");

        activeSpecs.forEach((spec, index) => {
            const li = document.createElement("li");
            li.className = "py-1.5 flex justify-between items-center text-xs font-mono text-gray-700 bg-gray-50 px-2 rounded border border-gray-100";
            li.innerHTML = `
                <div class="truncate mr-2" title="${spec.dataset_name} ➔ ${spec.obsspace} ➔ ${spec.variable} ➔ ${spec.attribute}">
                    <span class="text-blue-600 font-semibold">[${spec.dataset_name.split(' ')[0]}]</span> ${spec.variable} ➔ <span class="underline">${spec.attribute}</span>
                </div>
                <button class="text-red-500 hover:text-red-700 font-bold px-1 transition" data-index="${index}">Remove</button>
            `;
            specsBasket.appendChild(li);
        });
    }

    specsBasket.addEventListener("click", (e) => {
        if (e.target.hasAttribute("data-index")) {
            const indexToRemove = parseInt(e.target.getAttribute("data-index"), 10);
            activeSpecs.splice(indexToRemove, 1);
            renderBasket();
        }
    });

    btnClear.addEventListener("click", () => {
        activeSpecs = [];
        renderBasket();
        canvasSection.classList.add("hidden");
        plotImg.classList.add("hidden");
        plotImg.src = "";
    });

    // Plot Compilation Runner
    btnRender.addEventListener("click", async () => {
        canvasSection.classList.remove("hidden");
        plotLoading.classList.remove("hidden");
        plotImg.classList.add("hidden");

        try {
            const payloadSpecs = activeSpecs.map(s => ({
                dataset_id: s.dataset_id,
                obsspace: s.obsspace,
                variable: s.variable,
                attribute: s.attribute,
                mode: s.mode
            }));

            const res = await fetch("/plot", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ specs: payloadSpecs })
            });

            if (!res.ok) throw new Error();
            const data = await res.json();

            // Client-side cache-buster forces accurate PNG viewport paint cycles
            plotImg.src = `${data.image}?t=${new Date().getTime()}`;
            plotImg.classList.remove("hidden");
        } catch (err) {
            alert("Plot rendering sequence encountered an exception error.");
        } finally {
            plotLoading.classList.add("hidden");
        }
    });

    // Run Initializers
    loadDbInfo();
    initDatasets();
});
