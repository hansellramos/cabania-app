<template>
  <div class="p-4">
    <div class="d-flex flex-column flex-md-row align-items-start align-items-md-center justify-content-between gap-2 mb-4">
      <h1 class="m-0">Próximos Hospedajes</h1>
      <div class="d-flex flex-column flex-md-row gap-2 w-100 w-md-auto justify-content-md-end">
      <CFormInput
        v-model="customerSearch"
        class="customer-search"
        placeholder="Buscar por cliente"
        autocomplete="off"
        @update:model-value="updateUrlParams"
      />
      <div class="venue-search position-relative w-100 w-md-auto" style="max-width: 300px;">
        <CInputGroup>
          <CFormInput
            v-model="venueSearch"
            placeholder="Buscar por cabaña"
            @input="onVenueSearchInput"
            autocomplete="off"
          />
        </CInputGroup>
        <div v-if="venueSearch && filteredVenues.length" class="venue-dropdown">
          <div 
            v-for="venue in filteredVenues" 
            :key="venue.id" 
            class="venue-option" 
            @click="selectVenue(venue)"
          >
            {{ venue.name }}
          </div>
        </div>
      </div>
      </div>
    </div>
    
    <div v-if="selectedVenues.length > 0" class="d-flex align-items-center justify-content-end mb-4">
      <CButton color="secondary" size="sm" class="clear-all-btn me-2" @click="clearAllVenueFilters">
        <span class="me-1">Limpiar</span><CIcon icon="cilXCircle" size="sm" />
      </CButton>
      <div class="selected-venues">
        <div v-for="venue in selectedVenues" :key="venue.id" class="venue-chip">
          {{ venue.name }}
          <span class="venue-chip-close" @click="removeVenue(venue)">&times;</span>
        </div>
      </div>
    </div>
    
    <div v-if="customerSearch.trim() && accommodations.length && !visibleAccommodations.length" class="text-center text-body-secondary py-5">
      Ningún hospedaje próximo de un cliente que coincida con "{{ customerSearch.trim() }}"
    </div>

    <div v-for="(groupedItems, date) in groupedAccommodations" :key="date" class="mb-4">
      <div class="day-header d-flex align-items-center mb-2">
        <div class="day-title">{{ formatDate(date) }}</div>
      </div>
      
      <div class="event-column">
        <router-link
          v-for="block in blocksByDay[date] || []"
          :key="block.id"
          :to="{ path: '/business/venues/' + block.venue_id, query: { tab: 'bloqueos' } }"
          class="blocked-card d-flex align-items-center gap-3 mb-3 p-3 text-reset text-decoration-none"
          title="Fechas bloqueadas: nadie puede reservar estos días"
        >
          <CIcon icon="cilBan" size="lg" class="text-danger flex-shrink-0" />
          <div class="flex-grow-1">
            <div class="fw-semibold">{{ block.venue_data?.name || 'Cabaña' }} · Bloqueada</div>
            <div class="small text-body-secondary">{{ block.description }}</div>
          </div>
          <span class="badge border border-danger text-danger text-nowrap">{{ blockRange(block) }}</span>
        </router-link>
        <div v-for="item in groupedItems" :key="item.id" class="event-item mb-3">
          <div class="d-flex align-items-center">
            <CCard class="event-card w-100">
              <router-link
                v-if="item.customer_data"
                :to="{ path: '/business/accommodations/' + item.id, query: { tab: 'contrato' } }"
                :class="['contract-mark', `contract-mark--${contractMark(item).kind}`]"
                :title="contractMark(item).label"
                :aria-label="contractMark(item).label"
              >
                <CIcon :icon="contractMark(item).icon" size="sm" />
              </router-link>
              <router-link
                v-if="item.commission_agent_data"
                :to="{ path: '/business/accommodations/' + item.id, query: { tab: 'comisiones' } }"
                :class="['contract-mark', 'agent-mark', { 'agent-mark--alone': !item.customer_data }]"
                :title="`Comisionista: ${item.commission_agent_data.name || ''}`"
                :aria-label="`Comisionista: ${item.commission_agent_data.name || ''}`"
              >
                <CIcon icon="cilBriefcase" size="sm" />
              </router-link>
              <CCardBody class="p-3">
                <div class="row g-2">
                  <div class="col-12 col-md-2 d-flex flex-row flex-md-column align-items-center align-items-md-start gap-2 mb-2 mb-md-0">
                    <div class="d-flex align-items-center gap-2">
                      <div class="event-time fw-bold">{{ formatTime(item.time) }}</div>
                      <span 
                        v-if="getWeatherForAccommodation(item)" 
                        class="weather-badge"
                        :title="getWeatherForAccommodation(item)?.description"
                      >
                        <CIcon :icon="getWeatherForAccommodation(item)?.icon" size="sm" />
                        {{ getWeatherForAccommodation(item)?.temp_max }}°
                      </span>
                    </div>
                    <div :class="['event-duration', 'badge', colorMode === 'dark' ? 'border border-info text-info' : 'bg-info text-white']">{{ formatDurationHuman(item.duration) }}</div>
                  </div>
                  <div class="col-12 col-md-5">
                    <div class="venue-name">
                      <h5 class="mb-1">{{ item.venue_data?.name || 'Sin cabaña' }}</h5>
                    </div>
                    <div class="event-customer text-muted">
                      Cliente: {{ item.customer_data?.fullname || 'N/A' }}
                    </div>
                    <div v-if="(item.adults || 0) + (item.children || 0) > 0" :class="['event-attendees', 'badge', 'mt-1', colorMode === 'dark' ? 'border border-secondary text-secondary' : 'bg-secondary text-white']">
                      {{ formatAttendees(item.adults, item.children) }}
                    </div>
                  </div>
                  <div class="col-12 col-md-3">
                    <div class="financial-summary" v-if="getAgreedPrice(item) > 0">
                      <div class="d-flex justify-content-between">
                        <span class="text-muted small">Valor:</span>
                        <span class="text-primary fw-bold">{{ formatCurrency(getAgreedPrice(item)) }}</span>
                      </div>
                      <div class="d-flex justify-content-between">
                        <span class="text-muted small">Abonado:</span>
                        <span class="text-success">{{ formatCurrency(item.total_paid || 0) }}</span>
                      </div>
                      <div class="d-flex justify-content-between">
                        <span class="text-muted small">Saldo:</span>
                        <span v-if="item.pending_balance > 0" class="text-danger fw-bold">{{ formatCurrency(item.pending_balance) }}</span>
                        <span v-else-if="item.pending_balance === 0" :class="['badge', colorMode === 'dark' ? 'border border-success text-success' : 'bg-success text-white']">Pagado</span>
                        <span v-else class="text-warning">{{ formatCurrency(item.pending_balance) }}</span>
                      </div>
                    </div>
                    <div v-else class="text-muted small">Sin precio definido</div>
                  </div>
                  <div class="col-12 col-md-2 mt-2 mt-md-0">
                    <div class="d-flex flex-wrap gap-1 justify-content-start justify-content-md-end">
                      <router-link 
                        :to="'/business/accommodations/' + item.id" 
                        :class="['btn', 'btn-sm', colorMode === 'dark' ? 'btn-outline-secondary' : 'btn-secondary']"
                      >
                        <CIcon icon="cilZoom" size="sm" class="me-1" />Detalles
                      </router-link>
                      <a 
                        v-if="contactChannel(item.customer_data)" 
                        :href="contactChannel(item.customer_data).url" 
                        target="_blank" 
                        :class="['btn', 'btn-sm', colorMode === 'dark' ? `btn-outline-${contactChannel(item.customer_data).color}` : `btn-${contactChannel(item.customer_data).color}`, colorMode !== 'dark' ? 'text-white' : '']"
                      >
                        <CIcon :icon="contactChannel(item.customer_data).icon" size="sm" class="me-1" />{{ contactChannel(item.customer_data).label }}
                      </a>
                    </div>
                  </div>
                </div>
              </CCardBody>
            </CCard>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { todayIso } from '@/utils/dates'
import { ref, onMounted, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { CCard, CCardBody, CInputGroup, CFormInput, CButton, useColorModes } from '@coreui/vue'
import { CIcon } from '@coreui/icons-vue'
import { useSettingsStore } from '@/stores/settings'
import { contactChannel } from '@/utils/contactLinks'
import { useAuth } from '@/composables/useAuth'

const { colorMode } = useColorModes('coreui-free-vue-admin-template-theme')

const router = useRouter()
const route = useRoute()
const settingsStore = useSettingsStore()
const { user } = useAuth()

const accommodations = ref([])
const allVenues = ref([])
const venueSearch = ref('')
const selectedVenues = ref([])
const filteredVenues = ref([])
const weatherData = ref({})

const fetchVenues = async () => {
  try {
    const viewAll = user.value?.is_super_admin ? settingsStore.godModeViewAll : false
    const response = await fetch(`/api/venues?viewAll=${viewAll}`, { credentials: 'include' })
    if (response.ok) {
      allVenues.value = await response.json()
    }
  } catch (error) {
    console.error('Error fetching venues:', error)
  }
}

const fetchAccommodations = async () => {
  try {
    const today = todayIso()
    const viewAll = user.value?.is_super_admin ? settingsStore.godModeViewAll : false
    let url = `/api/accommodations?from_date=${today}&viewAll=${viewAll}`
    
    if (selectedVenues.value.length > 0) {
      const venueIds = selectedVenues.value.map(v => v.id).join(',')
      url += `&venue_ids=${venueIds}`
    }
    
    const response = await fetch(url, { credentials: 'include' })
    if (response.ok) {
      const data = await response.json()
      accommodations.value = data.map(item => ({
        ...item,
        date: item.date ? item.date.split('T')[0] : null,
        time: item.time ? item.time.split('T')[1]?.substring(0, 5) : null
      }))
    }
    await fetchDateBlocks()
  } catch (error) {
    console.error('Error fetching accommodations:', error)
  }
}

// Blocked dates (maintenance...) of the venues shown, under the day they start
// (or today, when they already started).
const dateBlocks = ref([])
const fetchDateBlocks = async () => {
  const venueIds = (selectedVenues.value.length ? selectedVenues.value : allVenues.value).map(v => v.id)
  if (!venueIds.length) { dateBlocks.value = []; return }
  try {
    const response = await fetch(`/api/date-blocks?from_date=${todayIso()}&venue_ids=${venueIds.join(',')}`, { credentials: 'include' })
    dateBlocks.value = response.ok ? await response.json() : []
  } catch (error) {
    console.error('Error fetching date blocks:', error)
  }
}
const blocksByDay = computed(() => {
  if (customerSearch.value.trim()) return {}
  const today = todayIso()
  const byDay = {}
  for (const block of dateBlocks.value) {
    const day = block.start_date < today ? today : block.start_date
    ;(byDay[day] ||= []).push(block)
  }
  return byDay
})
const blockRange = (block) => {
  const short = (iso) => {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  }
  return block.start_date === block.end_date ? short(block.start_date) : `${short(block.start_date)} → ${short(block.end_date)}`
}

const fetchWeatherForAccommodations = async () => {
  const uniqueRequests = new Map()
  
  for (const acc of accommodations.value) {
    const venue = acc.venue_data
    if (venue?.latitude && venue?.longitude && acc.date) {
      const key = `${venue.id}_${acc.date}`
      if (!uniqueRequests.has(key)) {
        uniqueRequests.set(key, {
          venueId: venue.id,
          lat: venue.latitude,
          lon: venue.longitude,
          date: acc.date
        })
      }
    }
  }
  
  for (const [key, req] of uniqueRequests) {
    if (weatherData.value[key]) continue
    
    try {
      const response = await fetch(`/api/weather?lat=${req.lat}&lon=${req.lon}&date=${req.date}`, { 
        credentials: 'include' 
      })
      if (response.ok) {
        const data = await response.json()
        if (data) {
          weatherData.value[key] = data
        }
      }
    } catch (error) {
      console.error('Error fetching weather:', error)
    }
  }
}

const getWeatherForAccommodation = (item) => {
  if (!item.venue_data?.latitude || !item.venue_data?.longitude || !item.date) {
    return null
  }
  const key = `${item.venue_data.id}_${item.date}`
  return weatherData.value[key] || null
}

const onVenueSearchInput = () => {
  if (!venueSearch.value) {
    filteredVenues.value = []
    return
  }
  
  const search = venueSearch.value.toLowerCase()
  const alreadySelectedIds = selectedVenues.value.map(v => v.id)
  filteredVenues.value = allVenues.value
    .filter(venue => 
      venue.name.toLowerCase().includes(search) && 
      !alreadySelectedIds.includes(venue.id)
    ).slice(0, 8)
}

const updateUrlParams = () => {
  const query = { ...route.query }
  
  if (selectedVenues.value.length > 0) {
    query.venues = selectedVenues.value.map(v => v.id).join(',')
  } else {
    delete query.venues
  }
  if (customerSearch.value.trim()) {
    query.cliente = customerSearch.value.trim()
  } else {
    delete query.cliente
  }
  
  router.replace({ query })
}

const loadVenuesFromUrl = async () => {
  if (route.query.venues && allVenues.value.length > 0) {
    const venueIds = route.query.venues.split(',')
    const venuesFromUrl = allVenues.value.filter(v => venueIds.includes(v.id))
    
    if (venuesFromUrl.length > 0) {
      selectedVenues.value = venuesFromUrl
      fetchAccommodations()
    }
  }
}

watch(() => settingsStore.godModeViewAll, () => {
  fetchVenues()
  fetchAccommodations()
})

const selectVenue = (venue) => {
  selectedVenues.value.push(venue)
  venueSearch.value = ''
  filteredVenues.value = []
  fetchAccommodations()
  updateUrlParams()
}

const removeVenue = (venue) => {
  selectedVenues.value = selectedVenues.value.filter(v => v.id !== venue.id)
  fetchAccommodations()
  updateUrlParams()
}

const clearAllVenueFilters = () => {
  selectedVenues.value = []
  venueSearch.value = ''
  fetchAccommodations()
  updateUrlParams()
}

// Search by client name, ignoring accents and case.
const customerSearch = ref(typeof route.query.cliente === 'string' ? route.query.cliente : '')
const normalize = (text) => (text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const visibleAccommodations = computed(() => {
  const words = normalize(customerSearch.value).split(/\s+/).filter(Boolean)
  if (!words.length) return accommodations.value
  return accommodations.value.filter(item => {
    const name = normalize(item.customer_data?.fullname)
    return words.every(word => name.includes(word))
  })
})

// The mark at the card's top-right corner: whether the guest signed the contract.
const contractMark = (item) => {
  if (item.contract_status === 'signed') return { kind: 'signed', icon: 'cilCheckCircle', label: 'Contrato firmado' }
  if (item.contract_status) return { kind: 'pending', icon: 'cilPencil', label: 'Contrato sin firmar' }
  return { kind: 'none', icon: 'cilDescription', label: 'Sin contrato' }
}

const groupedAccommodations = computed(() => {
  const grouped = {}
  visibleAccommodations.value.forEach(item => {
    if (!grouped[item.date]) {
      grouped[item.date] = []
    }
    grouped[item.date].push(item)
  })
  Object.keys(grouped).forEach(date => {
    grouped[date].sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  })
  // Days that only have a blocked range show up too.
  Object.keys(blocksByDay.value).forEach(date => { grouped[date] ||= [] })
  return Object.fromEntries(Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)))
})

const formatDate = (dateStr) => {
  if (!dateStr) return ''
  const [year, month, day] = dateStr.split('-')
  const date = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)))
  const weekday = date.toLocaleString('es-ES', { weekday: 'long', timeZone: 'UTC' })
  const monthName = date.toLocaleString('es-ES', { month: 'long', timeZone: 'UTC' })
  const dayNum = date.getUTCDate()
  return `${weekday}, ${dayNum} de ${monthName}`
}

const formatTime = (timeStr) => {
  if (!timeStr) return ''
  
  const [hours, minutes] = timeStr.split(':').map(Number)
  let period = 'AM'
  let hours12 = hours
  
  if (hours >= 12) {
    period = 'PM'
    hours12 = hours === 12 ? 12 : hours - 12
  } else if (hours === 0) {
    hours12 = 12
  }
  
  return `${hours12}:${minutes.toString().padStart(2, '0')} ${period}`
}

const formatDurationHuman = (duration) => {
  if (!duration) return ''
  const hours = Math.floor(duration / 3600)
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  
  if (days > 0) {
    return `${days}D${remainingHours > 0 ? ` ${remainingHours}H` : ''}`
  } else {
    return `${hours}H`
  }
}

const formatAttendees = (adults, children) => {
  const a = adults || 0
  const c = children || 0
  const total = a + c
  if (total === 0) return ''
  return `${total}(${a}A/${c}N)`
}

const getAgreedPrice = (item) => {
  return Number(item.agreed_price) || Number(item.calculated_price) || 0
}

const formatCurrency = (amount) => {
  if (amount === null || amount === undefined) return '$0'
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(amount)
}

onMounted(async () => {
  await fetchVenues()
  await loadVenuesFromUrl()
  if (selectedVenues.value.length === 0) {
    await fetchAccommodations()
    await fetchWeatherForAccommodations()
  }
})

watch(
  () => route.query.venues,
  async (newVenues) => {
    if (!newVenues && selectedVenues.value.length > 0) {
      selectedVenues.value = []
      await fetchAccommodations()
      await fetchWeatherForAccommodations()
    }
  }
)

watch(accommodations, async () => {
  await fetchWeatherForAccommodations()
})
</script>

<style scoped>
.day-header {
  background-color: #343a40;
  color: white;
  padding: 8px 16px;
  border-radius: 8px;
}

.day-title {
  font-size: 1.2rem;
  font-weight: 500;
  text-transform: capitalize;
}

.event-column {
  width: 100%;
}

.venue-search {
  width: 300px;
}
.customer-search {
  width: 240px;
}
@media (max-width: 767.98px) {
  .customer-search { width: 100%; max-width: 300px; }
}

.venue-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background-color: white;
  border: 1px solid #ced4da;
  border-radius: 0.25rem;
  max-height: 250px;
  overflow-y: auto;
  z-index: 1000;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
}

.venue-option {
  padding: 8px 12px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.venue-option:hover {
  background-color: #f8f9fa;
}

.clear-filter-btn {
  font-weight: 500;
  display: flex;
  align-items: center;
  padding: 0.375rem 0.75rem;
}

.selected-venues {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.venue-chip {
  display: inline-flex;
  align-items: center;
  background-color: #4285f4;
  color: white;
  padding: 4px 12px;
  border-radius: 16px;
  font-size: 0.875rem;
  font-weight: 500;
}

.venue-chip-close {
  margin-left: 6px;
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
  opacity: 0.8;
}

.venue-chip-close:hover {
  opacity: 1;
}

.event-card {
  position: relative;
  border-left: 4px solid var(--cui-primary);
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
  transition: transform 0.2s;
  background-color: var(--cui-card-bg);
}

.contract-mark {
  position: absolute;
  top: -10px;
  right: -10px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid var(--cui-body-bg);
  color: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}
.contract-mark--signed { background: var(--cui-success); }
.contract-mark--pending { background: var(--cui-warning); }
.contract-mark--none { background: var(--cui-secondary); }
/* Sold by a commission agent: next to the contract mark. */
.agent-mark { right: 24px; background: var(--cui-info); }
.agent-mark--alone { right: -10px; }

/* Blocked dates: nobody can book those days. */
.blocked-card {
  border: 1px dashed var(--cui-danger);
  border-radius: var(--cui-border-radius);
  background: rgba(var(--cui-danger-rgb), 0.06);
}
.blocked-card:hover { background: rgba(var(--cui-danger-rgb), 0.1); }

.event-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
}

.event-time {
  font-weight: 600;
  font-size: 1.1rem;
  color: var(--cui-primary);
}

.event-customer {
  line-height: 1.2;
  font-weight: 500;
}

.financial-summary {
  background-color: var(--cui-tertiary-bg);
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 0.9rem;
}

.financial-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}

.financial-row:last-child {
  margin-bottom: 0;
}

.financial-label {
  color: var(--cui-secondary-color);
}

.financial-value {
  font-weight: 500;
}

.weather-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 12px;
  background-color: var(--cui-tertiary-bg);
  color: var(--cui-body-color);
  font-size: 0.85rem;
  font-weight: 500;
  cursor: default;
}

.weather-badge i {
  font-size: 1rem;
}
</style>
