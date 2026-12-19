<template >
  <template v-if=storeLoaded>
    <div :class="css">
      <div class="home main_with_sidebar">
        <div class="main">
          <BudgetCmpt :month="currentMonth" />
        </div>
        <div class="sidebar">
          <div class="accountWidget">
            <AccountsWidget :page="'home'"/>
          </div>
        </div>
        <NavMenu :page="'home'" />
      </div>
    </div>
  </template>

  <template v-else>
      <Loader class="loader"/>
  </template>
</template>

<script lang="ts">
import AccountsWidget from '@/components/AccountsWidget.vue';
import BudgetCmpt from '@/components/BudgetCmpt.vue';
import NavMenu from '@/components/NavigationMenu.vue';
import Loader from '@/components/utils/Loader.vue';
import router, { RouterPages } from '@/router';
import { useOperationStore } from '@/stores/operationStore';
import { usePersonStore } from '@/stores/personStore';
import Time from '@/utils/Time';
import { defineComponent } from 'vue';

export default defineComponent({
  name: 'HomeView',
  data() {
    return {
      loadingTimeout: null as ReturnType<typeof setTimeout> | null
    }
  },
  created: async function () {
    // Set a timeout for loading - if it takes too long, show an error
    this.loadingTimeout = setTimeout(() => {
      console.error('HomeView - Loading timed out after 30 seconds')
      alert('Le chargement prend trop de temps. Veuillez rafraîchir la page.')
    }, 30000)
    
    try {
      await usePersonStore().init()
    } catch (e) {
      console.error('HomeView - Failed to initialize:', e)
      alert('Une erreur est survenue lors du chargement. Veuillez rafraîchir la page.')
    } finally {
      if (this.loadingTimeout) {
        clearTimeout(this.loadingTimeout)
        this.loadingTimeout = null
      }
    }
  },
  components: {
    BudgetCmpt,
    AccountsWidget,
    Loader,
    NavMenu
  },
  data () {
    return {
      currentMonth: Time.getCurrentMonth()
    }
  },
  computed: {
    css (): string {
      return usePersonStore().css
    },
    storeLoaded (): boolean {
      return useOperationStore().storeLoaded
    }
  },
  methods: {
    goToProfile () {
      router.push(RouterPages.profile)
    }
  }
})
</script>
