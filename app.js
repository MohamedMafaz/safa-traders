// --- PDF Generator Utility ---
function generateUserPDF(user, role, data) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(22);
    doc.setTextColor(37, 99, 235);
    doc.text("Safa Traders", 14, 20);

    doc.setFontSize(14);
    doc.setTextColor(100, 116, 139);
    doc.text(`${role.charAt(0).toUpperCase() + role.slice(1)} Statement`, 14, 28);

    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text(`Name: ${user.name}`, 14, 40);
    doc.text(`Phone: ${user.phone}`, 14, 46);
    doc.text(`Date Generated: ${new Date().toLocaleDateString()}`, 14, 52);

    if (role === 'customer') {
        renderCustomerPDFTable(doc, data);
    } else if (role === 'supplier') {
        renderSupplierPDFTable(doc, data);
    } else if (role === 'staff') {
        renderStaffPDFTable(doc, data, user);
    }

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(`Page ${i} of ${pageCount}`, doc.internal.pageSize.width - 25, doc.internal.pageSize.height - 10);
    }

    doc.save(`Safa_Traders_${role}_${user.name.replace(/\s+/g, '_')}.pdf`);
}

function renderCustomerPDFTable(doc, data) {
    doc.setFontSize(12);
    doc.text("Order History", 14, 62);
    const rows = data.orders.map(o => [new Date(o.created_at).toLocaleDateString(), o.total_amount.toFixed(2), o.paid_amount.toFixed(2), (o.total_amount - o.paid_amount).toFixed(2)]);
    doc.autoTable({ startY: 65, head: [['Date', 'Total (₹)', 'Paid (₹)', 'Balance (₹)']], body: rows, theme: 'striped', headStyles: { fillColor: [37, 99, 235] } });
}

function renderSupplierPDFTable(doc, data) {
    doc.setFontSize(12);
    doc.text("Purchase History", 14, 62);
    const rows = data.purchases.map(p => [new Date(p.created_at).toLocaleDateString(), p.total_amount.toFixed(2), p.paid_amount.toFixed(2), (p.total_amount - p.paid_amount).toFixed(2)]);
    doc.autoTable({ startY: 65, head: [['Date', 'Total (₹)', 'Paid (₹)', 'Balance (₹)']], body: rows, theme: 'striped', headStyles: { fillColor: [37, 99, 235] } });
}

function renderStaffPDFTable(doc, data, user) {
    const calc = calculateSalary(user, data.attendance, data.salaries);
    doc.setFontSize(12);
    doc.text("Salary Summary", 14, 62);
    doc.setFontSize(10);
    doc.text(`Total Due Balance: ₹${calc.dueBalance.toFixed(2)}`, 14, 70);
    doc.text(`Last Month Salary: ₹${calc.lastMonthSalary.toFixed(2)}`, 14, 76);

    doc.setFontSize(12);
    doc.text("Attendance Details", 14, 86);
    const rows = data.attendance.map(a => [a.date, a.status, a.notes || '-']);
    doc.autoTable({ startY: 90, head: [['Date', 'Status', 'Notes']], body: rows, theme: 'striped', headStyles: { fillColor: [37, 99, 235] } });
}

// --- Main Application Logic ---
const SUPABASE_URL = 'https://wwgqjdydulbmpnvyqysu.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3Z3FqZHlkdWxibXBudnlxeXN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjcxNDQ3ODAsImV4cCI6MjA4MjcyMDc4MH0.JnqCRG8zqFyZc8pkaWlGNX-Qggy667oEdUo4tFgvLfk';
const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let currentRole = null;
let userData = {};

// DOM Elements
const loginSection = document.getElementById('login-section');
const dashboardSection = document.getElementById('dashboard-section');
const loadingOverlay = document.getElementById('loading-overlay');
const loginBtn = document.getElementById('login-btn');
const phoneInput = document.getElementById('phone');
const loginError = document.getElementById('login-error');
const userNameDisplay = document.getElementById('user-name-display');
const userRoleDisplay = document.getElementById('user-role-display');
const tabsNav = document.getElementById('tabs-nav');
const summaryContainer = document.getElementById('summary-container');

// Sidebar Elements
const menuToggle = document.getElementById('menu-toggle');
const sidebar = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const closeMenu = document.getElementById('close-menu');
const logoutBtnHeader = document.getElementById('logout-btn-header');
const logoutBtnSidebar = document.getElementById('logout-btn-sidebar');
const exportPdfBtn = document.getElementById('export-pdf-btn');

lucide.createIcons();

// --- Event Listeners ---
loginBtn.addEventListener('click', handleLogin);
phoneInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleLogin(); });

const performLogout = () => {
    currentUser = null;
    currentRole = null;
    userData = {};
    showSection('login-section');
    phoneInput.value = '';
    closeSidebar();
};

logoutBtnHeader.addEventListener('click', performLogout);
logoutBtnSidebar.addEventListener('click', performLogout);

menuToggle.addEventListener('click', openSidebar);
closeMenu.addEventListener('click', closeSidebar);
sidebarOverlay.addEventListener('click', closeSidebar);

exportPdfBtn.addEventListener('click', () => {
    if (currentUser) generateUserPDF(currentUser, currentRole, userData);
});

// --- Sidebar Logic ---
function openSidebar() {
    sidebar.classList.add('active');
    sidebarOverlay.classList.add('active');
}

function closeSidebar() {
    sidebar.classList.remove('active');
    sidebarOverlay.classList.remove('active');
}

// --- Core Functions ---

/**
 * Normalizes a phone number by taking the last 10 digits.
 * Useful for matching formats like +91..., 0..., or just the number.
 */
function normalizePhone(phone) {
    const cleaned = phone.replace(/\D/g, ''); // Remove non-digits
    return cleaned.slice(-10); // Take last 10 digits
}

async function handleLogin() {
    const rawPhone = phoneInput.value.trim();
    if (!rawPhone) { showError('Please enter your phone number'); return; }

    const inputPhone10 = normalizePhone(rawPhone);
    if (inputPhone10.length < 10) {
        showError('Please enter a valid phone number');
        return;
    }

    setLoading(true);
    showError('');

    try {
        console.log('--- Login Attempt Start ---');
        console.log('Trying phone:', rawPhone, '(Normalized:', inputPhone10, ')');

        const tables = ['customers', 'suppliers', 'staff'];
        let matchedUser = null;
        let matchedRole = null;

        for (const table of tables) {
            console.log(`Searching table: ${table}...`);
            // We search with %inputPhone10 to match numbers with or without country codes
            const { data, error } = await client
                .from(table)
                .select('*')
                .ilike('phone', `%${inputPhone10}`);

            if (error) {
                console.error(`${table} lookup error:`, error);
                continue;
            }

            if (data && data.length > 0) {
                // If multiple matches, we double check the normalized version
                matchedUser = data.find(u => normalizePhone(u.phone) === inputPhone10);
                if (matchedUser) {
                    matchedRole = table.slice(0, -1); // 'customer', 'supplier', or 'staff' (staff stays staff)
                    if (table === 'staff') matchedRole = 'staff';
                    break;
                }
            }
        }

        if (!matchedUser) {
            console.log('No match found in any table');
            showError('No account found with this phone number.');
            setLoading(false);
            return;
        }

        currentUser = matchedUser;
        currentRole = matchedRole;

        console.log('Login successful for role:', currentRole);
        const fetchSuccess = await fetchAllData(currentUser.id, currentRole);
        if (!fetchSuccess) { showError('Failed to load your history. Please try again.'); return; }

        setupDashboard();
        showSection('dashboard-section');
    } catch (err) {
        console.error('System login error:', err);
        showError('An unexpected error occurred. Please refresh and try again.');
    } finally {
        setLoading(false);
    }
}

async function fetchAllData(id, role) {
    try {
        if (role === 'customer') {
            const { data: o } = await client.from('orders').select('*').eq('customer_id', id).order('created_at', { ascending: false });
            const { data: l } = await client.from('ledger_entries').select('*').eq('customer_id', id).order('date', { ascending: false });
            userData = { orders: o || [], ledger: l || [] };
        } else if (role === 'supplier') {
            const { data: p } = await client.from('purchases').select('*').eq('supplier_id', id).order('created_at', { ascending: false });
            const { data: l } = await client.from('ledger_entries').select('*').eq('supplier_id', id).order('date', { ascending: false });
            userData = { purchases: p || [], ledger: l || [] };
        } else if (role === 'staff') {
            const { data: a } = await client.from('staff_attendance').select('*').eq('staff_id', id).order('date', { ascending: false });
            const { data: s } = await client.from('staff_salary_payments').select('*').eq('staff_id', id).order('payment_date', { ascending: false });
            userData = { attendance: a || [], salaries: s || [] };
        }
        return true;
    } catch (err) {
        console.error('Fetch error:', err);
        return false;
    }
}

function calculateSalary(staff, attendance, payments) {
    const baseSalary = parseFloat(staff.base_salary) || 0;
    const dailyRate = baseSalary / 30;

    const totalPresentDays = attendance.filter(a => a.status === 'PRESENT').length;
    const totalHalfDays = attendance.filter(a => a.status === 'HALF_DAY').length;
    const effectiveDays = totalPresentDays + (totalHalfDays * 0.5);

    const totalEarned = effectiveDays * dailyRate;
    const totalPaid = payments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    const dueBalance = totalEarned - totalPaid;

    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthStr = `${(lastMonth.getMonth() + 1).toString().padStart(2, '0')}-${lastMonth.getFullYear()}`;

    const lastMonthAttendance = attendance.filter(a => {
        const d = new Date(a.date);
        return d.getMonth() === lastMonth.getMonth() && d.getFullYear() === lastMonth.getFullYear();
    });

    const lastMonthSalary = (lastMonthAttendance.filter(a => a.status === 'PRESENT').length + (lastMonthAttendance.filter(a => a.status === 'HALF_DAY').length * 0.5)) * dailyRate;

    return { totalEarned, totalPaid, dueBalance, lastMonthSalary, lastMonthStr };
}

function setupDashboard() {
    userNameDisplay.textContent = currentUser.name;
    userRoleDisplay.textContent = currentRole.charAt(0).toUpperCase() + currentRole.slice(1);

    renderSummary(currentRole);

    tabsNav.innerHTML = '';
    const tabs = getRoleTabs(currentRole);
    tabs.forEach((t, i) => {
        const btn = document.createElement('button');
        btn.className = `tab-btn ${i === 0 ? 'active' : ''}`;
        btn.dataset.tab = t.id;
        btn.innerHTML = `<i data-lucide="${t.icon}"></i><span>${t.label}</span>`;
        btn.onclick = () => setActiveTab(t.id);
        tabsNav.appendChild(btn);
    });
    lucide.createIcons();

    renderRoleData(currentRole);
    setActiveTab(tabs[0].id);
}

function renderSummary(role) {
    summaryContainer.innerHTML = '';
    if (role === 'staff') {
        const calc = calculateSalary(currentUser, userData.attendance, userData.salaries);
        addSummaryCard('Earned to Date', `₹${calc.totalEarned.toLocaleString()}`, 'card-primary');
        addSummaryCard('Total Paid', `₹${calc.totalPaid.toLocaleString()}`, 'card-success');
        addSummaryCard('Due Balance', `₹${calc.dueBalance.toLocaleString()}`, calc.dueBalance > 0 ? 'card-danger' : 'card-success');
        addSummaryCard(`Salary (${calc.lastMonthStr})`, `₹${calc.lastMonthSalary.toLocaleString()}`, 'card-warning');
    } else if (role === 'customer') {
        const total = userData.orders.reduce((sum, o) => sum + parseFloat(o.total_amount), 0);
        const paid = userData.orders.reduce((sum, o) => sum + parseFloat(o.paid_amount), 0);
        addSummaryCard('Total Orders', `₹${total.toLocaleString()}`, 'card-primary');
        addSummaryCard('Total Paid', `₹${paid.toLocaleString()}`, 'card-success');
        addSummaryCard('Balance Due', `₹${(total - paid).toLocaleString()}`, 'card-danger');
    }
}

function addSummaryCard(label, value, className) {
    const card = document.createElement('div');
    card.className = `summary-card ${className}`;
    card.innerHTML = `<h4>${label}</h4><div class="value">${value}</div>`;
    summaryContainer.appendChild(card);
}

function getRoleTabs(role) {
    if (role === 'customer') return [{ id: 'customer-orders', label: 'Orders', icon: 'shopping-cart' }, { id: 'customer-ledger', label: 'Ledger', icon: 'book-open' }];
    if (role === 'supplier') return [{ id: 'supplier-purchases', label: 'Purchases', icon: 'truck' }, { id: 'supplier-ledger', label: 'Ledger', icon: 'book-open' }];
    if (role === 'staff') return [{ id: 'staff-attendance', label: 'Attendance', icon: 'calendar' }, { id: 'staff-salaries', label: 'History', icon: 'history' }];
    return [];
}

function renderRoleData(role) {
    if (role === 'customer') {
        renderTable('customer-orders-body', userData.orders, o => `<td>${new Date(o.created_at).toLocaleDateString()}</td><td>${o.total_amount.toFixed(2)}</td><td>${o.paid_amount.toFixed(2)}</td><td>${(o.total_amount - o.paid_amount).toFixed(2)}</td>`);
        renderTable('customer-ledger-body', userData.ledger, e => `<td>${new Date(e.date).toLocaleDateString()}</td><td>${e.description || '-'}</td><td><span class="${e.transaction_type === 'CREDIT' ? 'type-credit' : 'type-debit'}">${e.transaction_type}</span></td><td>${e.amount.toFixed(2)}</td>`);
    } else if (role === 'supplier') {
        renderTable('supplier-purchases-body', userData.purchases, p => `<td>${new Date(p.created_at).toLocaleDateString()}</td><td>${p.total_amount.toFixed(2)}</td><td>${p.paid_amount.toFixed(2)}</td><td>${(p.total_amount - p.paid_amount).toFixed(2)}</td>`);
        renderTable('supplier-ledger-body', userData.ledger, e => `<td>${new Date(e.date).toLocaleDateString()}</td><td>${e.description || '-'}</td><td><span class="${e.transaction_type === 'CREDIT' ? 'type-credit' : 'type-debit'}">${e.transaction_type}</span></td><td>${e.amount.toFixed(2)}</td>`);
    } else if (role === 'staff') {
        renderTable('staff-attendance-body', userData.attendance, a => {
            let sClass = 'status-pending';
            if (a.status === 'PRESENT') sClass = 'status-paid';
            if (a.status === 'HALF_DAY') sClass = 'status-warning';
            return `<td>${a.date}</td><td><span class="status-badge ${sClass}">${a.status}</span></td><td>${a.notes || '-'}</td>`;
        });
        renderTable('staff-salaries-body', userData.salaries, s => `<td>${s.month_year}</td><td>${s.payment_date}</td><td>${s.amount.toFixed(2)}</td>`);
    }
}

function renderTable(id, data, rowFunc) {
    const body = document.getElementById(id);
    body.innerHTML = data.length ? '' : `<tr><td colspan="10" style="text-align:center">No data found</td></tr>`;
    data.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = rowFunc(item);
        body.appendChild(tr);
    });
}

function showSection(id) {
    document.querySelectorAll('section').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

function setActiveTab(tabId) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabId));
    document.querySelectorAll('.role-tab-content').forEach(content => content.classList.remove('active'));
    if (document.getElementById(`${tabId}-tab`)) {
        document.getElementById(`${tabId}-tab`).classList.add('active');
    }
}

function setLoading(isLoading) { loadingOverlay.classList.toggle('active', isLoading); }
function showError(msg) { loginError.textContent = msg; }
