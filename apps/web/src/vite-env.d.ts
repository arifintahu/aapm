/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHAIN_ID?: string;
  readonly VITE_CHAIN_NAME?: string;
  readonly VITE_RPC_URL?: string;
  readonly VITE_BLOCK_EXPLORER_URL?: string;
  readonly VITE_API_URL?: string;
  readonly VITE_WEB3AUTH_CLIENT_ID?: string;
  readonly VITE_WEB3AUTH_NETWORK?: string;
  readonly VITE_MOCK_USDC_ADDRESS?: string;
  readonly VITE_PREDICTION_MARKET_ADDRESS?: string;
  readonly VITE_SMART_ACCOUNT_FACTORY_ADDRESS?: string;
}
