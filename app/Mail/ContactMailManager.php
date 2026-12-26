<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class ContactMailManager extends Mailable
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
        return $this->view('emails.contact')
                    ->from(env('MAIL_FROM_ADDRESS'), env('MAIL_FROM_NAME'))
                    ->subject($this->array['subject'])
                    ->with([
                        'name' => $this->array['name'],
                        'email' => $this->array['email'],
                        'phone' => $this->array['phone'],
                        'content' => $this->array['content']
                    ]);
    }
}
