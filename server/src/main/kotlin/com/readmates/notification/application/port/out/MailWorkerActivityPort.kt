package com.readmates.notification.application.port.out

interface MailWorkerActivityPort {
    fun started()

    fun completed(processed: Int)

    fun failed()
}
