<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;
use Illuminate\Contracts\Queue\ShouldQueue;

class InvoiceEmailManager extends Mailable
{
    use Queueable, SerializesModels, \App\Mail\Concerns\LocalizedMail;
    /**
     * Create a new message instance.
     *
     * @return void
     */
    public $array;

    public function __construct($array)
    {
        $this->array = $array;
        $this->captureMailLocale();
    }
    /**
     * Build the message.
     *
     * @return $this
     */
     public function build()
     {
        $this->localizeMailSubject();
        return $this->view($this->array['view'])
                ->from(env('MAIL_FROM_ADDRESS'), env('MAIL_FROM_NAME'))
                ->subject($this->array['subject'])
                ->with([
                    'order' => $this->array['order']
                ]);
     }
}
