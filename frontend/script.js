function togglePassword() {
    const password = document.getElementById("password");
    const toggleBtn = document.querySelector(".toggle-password");
    if (password.type === "password") {
      password.type = "text";
      toggleBtn.textContent = "🙈";
    } else {
      password.type = "password";
      toggleBtn.textContent = "👁️";
    }
  }

// ===== LOGIN =====
async function login() {
    const username = document.getElementById('username').value.trim();
    const ward = document.getElementById('ward').value.trim();
    const password = document.getElementById('password').value;

    try {
        const res = await fetch('/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username,ward, password })
        });
        const data = await res.json();

        if (data.success) {
            window.location.href = '/dashboard.html';
        } else {
            document.getElementById('msg').innerText = data.msg;
        }
    } catch (err) {
        console.error('Login fetch error:', err);
        document.getElementById('msg').innerText = 'Server error';
    }
}

// ===== LOGOUT =====
async function logout() {
    try {
        await fetch('/logout');
        window.location.href = '/index.html';
    } catch (err) {
        console.error('Logout error:', err);
    }
}

// ===== LOAD REPORTS =====
async function loadReports() {
    try {
        const res = await fetch('/reports');
        const data = await res.json();

        if (!data.success) {
            alert(data.msg || 'Error loading reports');
            return;
        }

        const tbody = document.querySelector('#reportTable tbody');
        tbody.innerHTML = '';

        if (!data.data.length) {
            tbody.innerHTML = `<tr><td colspan="8">No records found</td></tr>`;
            return;
        }

        data.data.forEach(r => {
            console.log('Image Path:', r.image_local_path);
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${r.ward}</td>
                <td>${r.street}</td>
                <td>${r.state}</td>
                <td>${r.email}</td>
                <td><img src="/uploads/${r.image_local_path.replace(/\\/g, '/').split('/').pop()}" alt="report image" width="80"/></td>
                <td><button class="analysis" onclick="analyze('${r.image_local_path.replace(/\\/g, '/').split('/').pop()}')">Analyze</button></td>
                <td>
                    <select onchange="changeStatus(${r.id}, this.value)">
                        <option class="task" value="Pending" ${r.status === 'Pending' ? 'selected' : ''}>Pending</option>
                        <option class="task" value="In Progress" ${r.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                        <option class="task" value="Completed" ${r.status === 'Completed' ? 'selected' : ''}>Completed</option>
                    </select>
                </td>
            `;
            tbody.appendChild(tr);
        });

    } catch (err) {
        console.error('Load reports error:', err);
        alert('Failed to load reports');
        
    }
}


// ===== CHANGE STATUS =====
async function changeStatus(id, status) {
    try {
        const res = await fetch('/update-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, status })
        });
        const data = await res.json();
        if (!data.success) {
            alert(data.msg || 'Failed to update status');
        }
    } catch (err) {
        console.error('Update status fetch error:', err);
        alert('Error updating status');
    }
}

// ===== ANALYZE =====
async function analyze(imagePath) {
    try {
        const res = await fetch('/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image_path: `uploads/${imagePath}` })
        });

        if (res.ok) {
            // The response is HTML, replace the page content
            const html = await res.text();
            document.open();
            document.write(html);
            document.close();
        } else {
            const data = await res.json();
            alert(data.msg || 'Analysis failed');
        }
    } catch (err) {
        console.error('Analyze fetch error:', err);
        alert('Error during analysis');
    }
}

// ===== INITIALIZE =====
window.onload = () => {
    if (window.location.pathname.endsWith('dashboard.html') && document.querySelector('#reportTable')) {
        loadReports();
    }
};
