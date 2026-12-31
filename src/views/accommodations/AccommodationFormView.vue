<template>
  <CRow>
    <CCol :xs="12">
      <CCard class="mb-4">
        <CCardHeader>
          <strong>{{ isEdit ? 'Editar' : 'Crear' }} Hospedaje</strong>
        </CCardHeader>
        <CCardBody>
          <CAlert v-if="saveError" color="danger" class="py-2" dismissible @close="saveError = ''">{{ saveError }}</CAlert>
          <AccommodationForm
            v-model="form"
            :isEdit="isEdit"
            @submit="handleSubmit"
            @cancel="handleCancel"
          />
        </CCardBody>
      </CCard>
    </CCol>
  </CRow>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccommodationForm from '@/components/accommodations/AccommodationForm.vue'
import { getAccommodationById, createAccommodation, updateAccommodation } from '@/services/accommodationService'

const route = useRoute()
const router = useRouter()
let form = ref({ venue: '', date: '', time: '', duration: '', customer: '', adults: 0, children: 0, plan_id: '', calculated_price: null, agreed_price: null })
const isEdit = computed(() => !!route.params.id)
const saveError = ref('')

function formatDateForInput(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const year = d.getUTCFullYear()
  const month = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatTimeForInput(timeStr) {
  if (!timeStr) return ''
  if (timeStr.includes('T')) {
    const d = new Date(timeStr)
    const hours = String(d.getUTCHours()).padStart(2, '0')
    const mins = String(d.getUTCMinutes()).padStart(2, '0')
    return `${hours}:${mins}`
  }
  return timeStr.slice(0, 5)
}

onMounted(async () => {
  // Prefill from the reseller availability search (?venue=&plan_id=&date=&adults=…)
  if (!isEdit.value && route.query.venue) {
    const q = route.query
    form.value = {
      ...form.value,
      venue: String(q.venue),
      plan_id: q.plan_id ? String(q.plan_id) : '',
      date: q.date ? String(q.date) : '',
      adults: parseInt(q.adults, 10) || 0,
      children: parseInt(q.children, 10) || 0,
      duration: parseInt(q.duration, 10) || ''
    }
  }
  if (isEdit.value) {
    const accommodation = await getAccommodationById(route.params.id)
    if (accommodation) {
      form.value = {
        ...accommodation,
        date: formatDateForInput(accommodation.date),
        time: formatTimeForInput(accommodation.time),
        duration: Number(accommodation.duration) || 0
      }
    }
  }
})

async function handleSubmit(data) {
  saveError.value = ''
  try {
    if (isEdit.value) await updateAccommodation(route.params.id, data)
    else await createAccommodation(data)
  } catch (err) {
    // E.g. the venue has those days blocked.
    saveError.value = err.message
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  router.push('/business/accommodations')
}

function handleCancel() {
  router.push('/business/accommodations')
}
</script>
