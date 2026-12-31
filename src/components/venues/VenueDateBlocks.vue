<template>
  <div>
    <p class="text-body-secondary small mb-3">
      Bloquea días por mantenimiento, uso propio u otra razón. Esos días se ven ocupados en la página pública,
      en el chat de IA, en la búsqueda de comisionistas y en la API. La descripción solo la ve tu equipo.
    </p>

    <CForm class="row g-2 align-items-end mb-4" @submit.prevent="save">
      <CCol sm="6" md="3">
        <CFormLabel for="block-start" class="small mb-1">Desde</CFormLabel>
        <CFormInput id="block-start" v-model="form.start_date" type="date" :min="today" required @change="syncEnd" />
      </CCol>
      <CCol sm="6" md="3">
        <CFormLabel for="block-end" class="small mb-1">Hasta (incluido)</CFormLabel>
        <CFormInput id="block-end" v-model="form.end_date" type="date" :min="form.start_date || today" required />
      </CCol>
      <CCol md="4">
        <CFormLabel for="block-description" class="small mb-1">Descripción (privada)</CFormLabel>
        <CFormInput id="block-description" v-model="form.description" maxlength="200" placeholder="Ej: Mantenimiento de la piscina" required />
      </CCol>
      <CCol md="2" class="d-grid">
        <CButton type="submit" color="primary" :disabled="saving">
          <CSpinner v-if="saving" size="sm" class="me-1" />Bloquear
        </CButton>
      </CCol>
    </CForm>

    <CAlert v-if="error" color="danger" class="py-2 small">{{ error }}</CAlert>
    <CAlert v-if="warning" color="warning" class="py-2 small" dismissible @close="warning = ''">
      {{ warning }}
    </CAlert>

    <div v-if="loading" class="text-center py-3"><CSpinner size="sm" color="primary" /></div>
    <template v-else>
      <div v-if="!blocks.length" class="text-body-secondary small">No hay fechas bloqueadas.</div>
      <CListGroup v-else>
        <CListGroupItem v-for="b in blocks" :key="b.id" class="d-flex justify-content-between align-items-center gap-2">
          <div>
            <div class="fw-semibold">{{ rangeLabel(b) }}</div>
            <div class="small text-body-secondary">{{ b.description }}</div>
          </div>
          <CButton
            color="danger"
            variant="ghost"
            size="sm"
            :disabled="removing === b.id"
            :title="confirming === b.id ? 'Confirmar' : 'Quitar bloqueo'"
            @click="remove(b)"
          >
            <CSpinner v-if="removing === b.id" size="sm" />
            <template v-else>{{ confirming === b.id ? '¿Quitar?' : 'Quitar' }}</template>
          </CButton>
        </CListGroupItem>
      </CListGroup>
      <CButton v-if="!showPast" color="link" size="sm" class="px-0 mt-2" @click="showPast = true; load()">
        Ver también los bloqueos pasados
      </CButton>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const props = defineProps({ venueId: { type: String, required: true } })

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
const blocks = ref([])
const loading = ref(false)
const saving = ref(false)
const removing = ref('')
const confirming = ref('')
const error = ref('')
const warning = ref('')
const showPast = ref(false)
const form = ref({ start_date: '', end_date: '', description: '' })

const dayLabel = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CO', {
  timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
})
function rangeLabel(b) {
  if (b.start_date === b.end_date) return dayLabel(b.start_date)
  const days = Math.round((new Date(b.end_date) - new Date(b.start_date)) / 86400000) + 1
  return `${dayLabel(b.start_date)} → ${dayLabel(b.end_date)} (${days} días)`
}

function syncEnd() {
  if (!form.value.end_date || form.value.end_date < form.value.start_date) form.value.end_date = form.value.start_date
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetch(`/api/venues/${props.venueId}/date-blocks${showPast.value ? '?past=true' : ''}`, { credentials: 'include' })
    const data = await res.json().catch(() => [])
    if (!res.ok) throw new Error(data.error || 'No se pudieron cargar los bloqueos')
    blocks.value = data
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  error.value = ''
  warning.value = ''
  try {
    const res = await fetch(`/api/venues/${props.venueId}/date-blocks`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form.value)
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'No se pudo bloquear')
    if (data.overlapping_bookings?.length) {
      const days = data.overlapping_bookings.map(b => dayLabel(b.date)).join(', ')
      warning.value = `Ojo: ya hay ${data.overlapping_bookings.length === 1 ? 'un alquiler' : `${data.overlapping_bookings.length} alquileres`} en esos días (${days}). El bloqueo no los cancela.`
    }
    form.value = { start_date: '', end_date: '', description: '' }
    await load()
  } catch (err) {
    error.value = err.message
  } finally {
    saving.value = false
  }
}

async function remove(b) {
  if (confirming.value !== b.id) {
    confirming.value = b.id
    setTimeout(() => { if (confirming.value === b.id) confirming.value = '' }, 4000)
    return
  }
  confirming.value = ''
  removing.value = b.id
  error.value = ''
  try {
    const res = await fetch(`/api/venues/${props.venueId}/date-blocks/${b.id}`, { method: 'DELETE', credentials: 'include' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'No se pudo quitar el bloqueo')
    blocks.value = blocks.value.filter(x => x.id !== b.id)
  } catch (err) {
    error.value = err.message
  } finally {
    removing.value = ''
  }
}

onMounted(load)
</script>
