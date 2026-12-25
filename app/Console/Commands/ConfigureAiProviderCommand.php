<?php

namespace App\Console\Commands;

use App\Models\AI\AiProvider;
use App\Services\AI\AiConfigService;
use App\Services\AI\AiGatewayService;
use App\Services\AI\Security\AiCredentialService;
use App\Services\AI\Security\EndpointSecurityValidator;
use Illuminate\Console\Command;

class ConfigureAiProviderCommand extends Command
{
    protected $signature = 'ai:configure-provider
        {slug : Provider slug (e.g., google-ai-studio, openai, deepseek, anthropic)}
        {--api-key= : Plain API key (encrypted before storing in database)}
        {--base-url= : Optional custom HTTPS base URL}
        {--activate : Activate provider and enable master AI switch}
        {--test : Test connection immediately after saving}
        {--discover : Discover models after saving}';

    protected $description = 'Securely configure and encrypt an AI provider API key in the database without hardcoding secrets.';

    public function handle(
        AiCredentialService $credentials,
        EndpointSecurityValidator $endpointValidator,
        AiGatewayService $gateway,
        AiConfigService $config,
    ): int {
        $slug = (string) $this->argument('slug');
        $provider = AiProvider::where('slug', $slug)->first();

        if (!$provider) {
            $this->error("AI provider [{$slug}] not found. Run AiSystemSeeder first.");
            return self::FAILURE;
        }

        $apiKey = (string) ($this->option('api-key') ?: '');
        if ($apiKey !== '') {
            $provider->api_key_encrypted = $credentials->encryptSecret($apiKey);
            $provider->api_key_last4 = $credentials->extractLast4($apiKey);
        }

        $baseUrl = (string) ($this->option('base-url') ?: '');
        if ($baseUrl !== '') {
            $provider->api_base_url = $endpointValidator->validateBaseUrl($baseUrl);
        }

        if ($this->option('activate')) {
            $provider->is_active = true;
            $config->setSetting('ai_enabled', true, 'boolean', 'general');
        }

        $provider->save();
        AiConfigService::clearCache();

        $this->info("Saved provider [{$provider->display_name}] (key: {$provider->masked_api_key}, active: " . ($provider->is_active ? 'yes' : 'no') . ').');

        if ($this->option('test')) {
            $res = $gateway->testProviderConnection($provider);
            if ($res['ok']) {
                $this->info("Connection test PASSED ({$res['latency_ms']} ms): {$res['message']}");
            } else {
                $this->error("Connection test FAILED ({$res['latency_ms']} ms): {$res['message']}");
                return self::FAILURE;
            }
        }

        if ($this->option('discover')) {
            $models = $gateway->discoverAndSyncModels($provider, true);
            $this->info('Discovered/synced ' . count($models) . ' models.');
        }

        return self::SUCCESS;
    }
}
